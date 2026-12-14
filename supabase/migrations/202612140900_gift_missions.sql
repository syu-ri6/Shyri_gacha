create table if not exists public.gift_mission_submissions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 kind text not null check(kind in ('illustration','letter','birthday_post','voice_message','stream_memory','handmade_photo','birthday_video')),
 body text, post_url text, asset_path text, asset_mime_type text,
 share_public boolean not null default false,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 submitted_at timestamptz not null default now(), reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id), admin_note text, updated_at timestamptz not null default now(),
 constraint gift_mission_content_check check(
  (kind='illustration' and asset_path is not null and asset_mime_type is not null and asset_mime_type like 'image/%' and body is null and post_url is null)
  or (kind='handmade_photo' and asset_path is not null and asset_mime_type is not null and asset_mime_type like 'image/%' and body is null and post_url is null and share_public=false)
  or (kind='voice_message' and asset_path is not null and asset_mime_type is not null and asset_mime_type like 'audio/%' and body is null and post_url is null and share_public=false)
  or (kind='birthday_video' and asset_path is not null and asset_mime_type is not null and asset_mime_type like 'video/%' and body is null and post_url is null and share_public=false)
  or (kind in ('letter','stream_memory') and body is not null and post_url is null and asset_path is null and asset_mime_type is null and share_public=false)
  or (kind='birthday_post' and post_url is not null and body is null and asset_path is null and asset_mime_type is null and share_public=false)
 )
);
create unique index if not exists gift_mission_one_kind_per_user on public.gift_mission_submissions(user_id,kind);
create index if not exists gift_mission_review_queue on public.gift_mission_submissions(status,submitted_at desc);
alter table public.gift_mission_submissions enable row level security;
revoke all on public.gift_mission_submissions from anon,authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('shuri-gift-mission','shuri-gift-mission',false,26214400,array[
 'image/jpeg','image/png','image/webp','image/gif',
 'audio/mp4','audio/x-m4a','audio/m4a','audio/mpeg','audio/wav','audio/x-wav','audio/webm','audio/aac','audio/ogg',
 'video/mp4','video/webm','video/quicktime'
])
on conflict(id) do update set public=false,file_size_limit=26214400,allowed_mime_types=array[
 'image/jpeg','image/png','image/webp','image/gif',
 'audio/mp4','audio/x-m4a','audio/m4a','audio/mpeg','audio/wav','audio/x-wav','audio/webm','audio/aac','audio/ogg',
 'video/mp4','video/webm','video/quicktime'
];

alter table public.ticket_ledger drop constraint if exists ticket_ledger_reason_check;
alter table public.ticket_ledger add constraint ticket_ledger_reason_check check(reason in ('admin_grant','admin_revoke','draw','mission_reward'));

create or replace function public.shuri_admin_review_gift_mission(target_submission uuid,decision text,reviewer_id uuid,review_note text)
returns void language plpgsql security definer set search_path='' as $$
declare submission public.gift_mission_submissions%rowtype;
begin
 if decision not in ('approved','rejected') then raise exception 'Invalid review decision'; end if;
 select * into submission from public.gift_mission_submissions where id=target_submission for update;
 if not found then raise exception 'Submission not found'; end if;
 if submission.status<>'pending' then raise exception 'Submission has already been reviewed'; end if;
 if decision='approved' then
  if not exists(select 1 from public.profiles where id=submission.user_id and verification_status='verified') then raise exception 'User must be verified before receiving a ticket'; end if;
  insert into public.ticket_ledger(user_id,delta,reason,admin_id) values(submission.user_id,1,'mission_reward',reviewer_id);
 end if;
 update public.gift_mission_submissions set status=decision,reviewed_at=now(),reviewed_by=reviewer_id,
  admin_note=nullif(left(coalesce(review_note,''),500),''),updated_at=now() where id=target_submission;
end;
$$;
revoke all on function public.shuri_admin_review_gift_mission(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.shuri_admin_review_gift_mission(uuid,text,uuid,text) to service_role;
