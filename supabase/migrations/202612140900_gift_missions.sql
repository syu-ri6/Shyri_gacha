create table if not exists shuri_gacha.gift_mission_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('illustration','letter','birthday_post','voice_message','stream_memory','handmade_photo','birthday_video')),
  body text,
  post_url text,
  asset_path text,
  asset_mime_type text,
  share_public boolean not null default false,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  admin_note text,
  updated_at timestamptz not null default now(),
  constraint gift_mission_content_check check (
    (kind = 'illustration' and asset_path is not null and asset_mime_type like 'image/%' and body is null and post_url is null)
    or (kind = 'handmade_photo' and asset_path is not null and asset_mime_type like 'image/%' and body is null and post_url is null and not share_public)
    or (kind = 'voice_message' and asset_path is not null and asset_mime_type like 'audio/%' and body is null and post_url is null and not share_public)
    or (kind = 'birthday_video' and asset_path is not null and asset_mime_type like 'video/%' and body is null and post_url is null and not share_public)
    or (kind in ('letter','stream_memory') and body is not null and post_url is null and asset_path is null and asset_mime_type is null and not share_public)
    or (kind = 'birthday_post' and post_url is not null and body is null and asset_path is null and asset_mime_type is null and not share_public)
  ),
  constraint gift_mission_asset_owner_path check (asset_path is null or asset_path like user_id::text || '/%')
);

create unique index if not exists gift_mission_one_kind_per_user
  on shuri_gacha.gift_mission_submissions(user_id, kind);
create index if not exists gift_mission_review_queue
  on shuri_gacha.gift_mission_submissions(status, submitted_at desc);
alter table shuri_gacha.gift_mission_submissions enable row level security;
revoke all on shuri_gacha.gift_mission_submissions from anon, authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values (
  'shuri-gacha-gift-submissions', 'shuri-gacha-gift-submissions', false, 26214400,
  array['image/jpeg','image/png','image/webp','image/gif','audio/mp4','audio/x-m4a','audio/m4a','audio/mpeg','audio/wav','audio/x-wav','audio/webm','audio/aac','audio/ogg','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.shuri_is_gift_mission_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
    and exists (select 1 from shuri_gacha.admins a where a.user_id = auth.uid());
$$;

create or replace function public.shuri_can_read_public_gift_asset(object_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from shuri_gacha.gift_mission_submissions s
    where s.asset_path = object_path
      and s.kind = 'illustration'
      and s.status = 'approved'
      and s.share_public = true
  );
$$;

revoke all on function public.shuri_is_gift_mission_admin() from public;
revoke all on function public.shuri_can_read_public_gift_asset(text) from public;
grant execute on function public.shuri_is_gift_mission_admin() to anon, authenticated;
grant execute on function public.shuri_can_read_public_gift_asset(text) to anon, authenticated;

drop policy if exists gift_mission_upload_own on storage.objects;
create policy gift_mission_upload_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'shuri-gacha-gift-submissions'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists gift_mission_delete_own on storage.objects;
create policy gift_mission_delete_own on storage.objects for delete to authenticated
  using (
    bucket_id = 'shuri-gacha-gift-submissions'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists gift_mission_read_admin on storage.objects;
create policy gift_mission_read_admin on storage.objects for select to authenticated
  using (
    bucket_id = 'shuri-gacha-gift-submissions'
    and public.shuri_is_gift_mission_admin()
  );

drop policy if exists gift_mission_read_public_art on storage.objects;
create policy gift_mission_read_public_art on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'shuri-gacha-gift-submissions'
    and public.shuri_can_read_public_gift_asset(name)
  );

create or replace function public.shuri_submit_gift_mission(
  mission_kind text,
  mission_body text,
  mission_post_url text,
  mission_asset_path text,
  mission_asset_mime_type text,
  mission_share_public boolean
)
returns table (submission_id uuid, previous_asset_path text)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  existing shuri_gacha.gift_mission_submissions%rowtype;
  saved_id uuid;
  old_asset text;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  if mission_kind not in ('illustration','letter','birthday_post','voice_message','stream_memory','handmade_photo','birthday_video') then
    raise exception 'Invalid mission kind';
  end if;
  if mission_asset_path is not null and mission_asset_path not like uid::text || '/%' then
    raise exception 'Invalid asset path';
  end if;
  if mission_kind = 'illustration' and mission_share_public is null then
    raise exception 'Choose whether the illustration may be shown in the gallery';
  end if;

  select * into existing from shuri_gacha.gift_mission_submissions s
    where s.user_id = uid and s.kind = mission_kind for update;
  if found then
    if existing.status <> 'rejected' then raise exception 'This mission has already been submitted'; end if;
    old_asset := existing.asset_path;
    update shuri_gacha.gift_mission_submissions s set
      body = mission_body,
      post_url = mission_post_url,
      asset_path = mission_asset_path,
      asset_mime_type = mission_asset_mime_type,
      share_public = coalesce(mission_share_public, false),
      status = 'pending',
      submitted_at = now(),
      reviewed_at = null,
      reviewed_by = null,
      admin_note = null,
      updated_at = now()
    where s.id = existing.id and s.status = 'rejected'
    returning s.id into saved_id;
    if saved_id is null then raise exception 'Submission state changed; reload and try again'; end if;
  else
    insert into shuri_gacha.gift_mission_submissions(user_id, kind, body, post_url, asset_path, asset_mime_type, share_public)
    values(uid, mission_kind, mission_body, mission_post_url, mission_asset_path, mission_asset_mime_type, coalesce(mission_share_public, false))
    returning id into saved_id;
  end if;
  return query select saved_id, old_asset;
end;
$$;

create or replace function public.shuri_get_my_gift_missions()
returns table (id uuid, kind text, status text, share_public boolean, submitted_at timestamptz, reviewed_at timestamptz, admin_note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  return query select s.id, s.kind, s.status, s.share_public, s.submitted_at, s.reviewed_at, s.admin_note
    from shuri_gacha.gift_mission_submissions s
    where s.user_id = auth.uid()
    order by s.submitted_at desc;
end;
$$;

create or replace function public.shuri_admin_list_gift_mission_submissions()
returns table (
  id uuid, user_id uuid, kind text, body text, post_url text, asset_path text,
  asset_mime_type text, share_public boolean, status text, submitted_at timestamptz,
  reviewed_at timestamptz, admin_note text, reality_name text, verification_status text
)
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not exists (select 1 from shuri_gacha.admins a where a.user_id = uid) then raise exception 'Forbidden'; end if;
  return query
    select s.id, s.user_id, s.kind, s.body, s.post_url, s.asset_path, s.asset_mime_type,
      s.share_public, s.status, s.submitted_at, s.reviewed_at, s.admin_note,
      p.reality_name, p.verification_status
    from shuri_gacha.gift_mission_submissions s
    left join shuri_gacha.profiles p on p.user_id = s.user_id
    order by s.submitted_at desc
    limit 200;
end;
$$;

create or replace function public.shuri_admin_review_gift_mission(target_submission uuid, decision text, review_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  submission shuri_gacha.gift_mission_submissions%rowtype;
begin
  if uid is null or not exists (select 1 from shuri_gacha.admins a where a.user_id = uid) then raise exception 'Forbidden'; end if;
  if decision not in ('approved','rejected') then raise exception 'Invalid review decision'; end if;
  select * into submission from shuri_gacha.gift_mission_submissions s where s.id = target_submission for update;
  if not found then raise exception 'Submission not found'; end if;
  if submission.status <> 'pending' then raise exception 'Submission has already been reviewed'; end if;
  if decision = 'approved' then
    perform public.shuri_admin_grant_tickets(submission.user_id, 1);
  end if;
  update shuri_gacha.gift_mission_submissions s set
    status = decision,
    reviewed_at = now(),
    reviewed_by = uid,
    admin_note = nullif(left(coalesce(review_note, ''), 500), ''),
    updated_at = now()
  where s.id = target_submission;
end;
$$;

create or replace function public.shuri_get_public_gift_gallery()
returns table (id uuid, asset_path text, submitted_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, s.asset_path, s.submitted_at
  from shuri_gacha.gift_mission_submissions s
  where s.kind = 'illustration' and s.status = 'approved' and s.share_public = true
  order by s.submitted_at desc
  limit 100;
$$;

revoke all on function public.shuri_submit_gift_mission(text,text,text,text,text,boolean) from public, anon;
revoke all on function public.shuri_get_my_gift_missions() from public, anon;
revoke all on function public.shuri_admin_list_gift_mission_submissions() from public, anon;
revoke all on function public.shuri_admin_review_gift_mission(uuid,text,text) from public, anon;
revoke all on function public.shuri_get_public_gift_gallery() from public;
grant execute on function public.shuri_submit_gift_mission(text,text,text,text,text,boolean) to authenticated;
grant execute on function public.shuri_get_my_gift_missions() to authenticated;
grant execute on function public.shuri_admin_list_gift_mission_submissions() to authenticated;
grant execute on function public.shuri_admin_review_gift_mission(uuid,text,text) to authenticated;
grant execute on function public.shuri_get_public_gift_gallery() to anon, authenticated;
