create table shuri_gacha.profile_customizations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  avatar_png text,
  favorite_prize_ids uuid[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table shuri_gacha.profile_customizations enable row level security;
revoke all on shuri_gacha.profile_customizations from anon, authenticated;

create or replace function public.shuri_save_profile_customization(avatar text, favorites uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); png bytea; ids uuid[]:=coalesce(favorites,'{}');
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  if cardinality(ids)>3 or cardinality(ids)<>(select count(distinct x) from unnest(ids) x) then
    raise exception 'Select up to three different cards';
  end if;
  if exists(select 1 from unnest(ids) x where not exists(
    select 1 from shuri_gacha.draws d join shuri_gacha.draw_items i on i.draw_id=d.id
    where d.user_id=uid and i.prize_id=x
  )) then raise exception 'Card not owned'; end if;
  if avatar is not null then
    if length(avatar)>350000 or avatar !~ '^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$' then raise exception 'Invalid avatar'; end if;
    png:=decode(substr(avatar,23),'base64');
    if octet_length(png)<24 or substring(png from 1 for 8)<>decode('89504e470d0a1a0a','hex') then raise exception 'Invalid PNG'; end if;
    if get_byte(png,16)<>0 or get_byte(png,17)<>0 or get_byte(png,18)>1
       or get_byte(png,20)<>0 or get_byte(png,21)<>0 or get_byte(png,22)>1
       or (get_byte(png,18)=1 and get_byte(png,19)<>0)
       or (get_byte(png,22)=1 and get_byte(png,23)<>0)
       or get_byte(png,18)*256+get_byte(png,19)=0
       or get_byte(png,22)*256+get_byte(png,23)=0 then raise exception 'Avatar must be at most 256px'; end if;
  end if;
  insert into shuri_gacha.profile_customizations(user_id,avatar_png,favorite_prize_ids)
    values(uid,avatar,ids) on conflict(user_id) do update
    set avatar_png=excluded.avatar_png,favorite_prize_ids=excluded.favorite_prize_ids,updated_at=now();
end; $$;

create or replace function public.shuri_get_profile_customization()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); result jsonb;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select jsonb_build_object(
    'avatar',(select c.avatar_png from shuri_gacha.profile_customizations c where c.user_id=uid),
    'favorites',coalesce((select to_jsonb(c.favorite_prize_ids) from shuri_gacha.profile_customizations c where c.user_id=uid),'[]'::jsonb),
    'total_pulls',coalesce((select sum(d.pull_count) from shuri_gacha.draws d where d.user_id=uid),0),
    'cards',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'rarity',p.rarity,
       'image_url',p.card_image_url,'image_path',p.card_image_path) order by p.rarity,p.title)
      from shuri_gacha.prizes p where exists(select 1 from shuri_gacha.draw_items i
      join shuri_gacha.draws d on d.id=i.draw_id where d.user_id=uid and i.prize_id=p.id)),'[]'::jsonb)
  ) into result;
  return result;
end; $$;

create table shuri_gacha.profile_share_missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null references shuri_gacha.events(id),
  post_url text not null,
  status text not null default 'pending' check(status in ('pending','approved','rejected')),
  admin_note text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  reward_claimed_at timestamptz,
  unique(user_id,event_id)
);
alter table shuri_gacha.profile_share_missions enable row level security;
revoke all on shuri_gacha.profile_share_missions from anon,authenticated;

create or replace function shuri_gacha.credit_mission_ticket(uid uuid)
returns void language plpgsql set search_path='' as $$
begin
  insert into shuri_gacha.ticket_wallets(user_id,balance) values(uid,1)
    on conflict(user_id) do update set balance=shuri_gacha.ticket_wallets.balance+1,updated_at=now();
  insert into shuri_gacha.ticket_ledger(user_id,delta,reason,draw_id) values(uid,1,'adjustment',null);
end; $$;
revoke all on function shuri_gacha.credit_mission_ticket(uuid) from public,anon,authenticated;

create or replace function public.shuri_claim_gift_reward(target_submission uuid)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); submission shuri_gacha.gift_mission_submissions%rowtype;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select * into submission from shuri_gacha.gift_mission_submissions s
    where s.id=target_submission and s.user_id=uid for update;
  if not found or submission.status<>'approved' then raise exception 'Reward not available'; end if;
  if submission.reward_claimed_at is not null then raise exception 'Reward already claimed'; end if;
  update shuri_gacha.gift_mission_submissions set reward_claimed_at=now(),updated_at=now() where id=submission.id;
  perform shuri_gacha.credit_mission_ticket(uid);
end; $$;

create or replace function public.shuri_get_my_profile_share_missions()
returns table(event_id uuid,event_title text,submission_id uuid,post_url text,status text,admin_note text,claimed boolean,can_submit boolean)
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  return query select e.id,e.title,s.id,s.post_url,coalesce(s.status,'not_submitted'),s.admin_note,
    s.reward_claimed_at is not null,
    (e.status='active' and (e.starts_at is null or now()>=e.starts_at)
      and (e.ends_at is null or now()<e.ends_at) and (s.id is null or s.status='rejected'))
  from shuri_gacha.events e left join shuri_gacha.profile_share_missions s on s.event_id=e.id and s.user_id=uid
  where s.id is not null or (e.status='active' and (e.starts_at is null or now()>=e.starts_at)
    and (e.ends_at is null or now()<e.ends_at))
  order by e.created_at desc;
end; $$;

create or replace function public.shuri_submit_profile_share(target_event uuid,post text)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); canonical text; existing shuri_gacha.profile_share_missions%rowtype;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  if not exists(select 1 from shuri_gacha.events e where e.id=target_event and e.status='active'
    and (e.starts_at is null or now()>=e.starts_at) and (e.ends_at is null or now()<e.ends_at)) then
    raise exception 'Event is not accepting submissions';
  end if;
  if post is null or length(post)>500 or post !~ '^https://(www\.)?(x\.com|twitter\.com)/[A-Za-z0-9_]{1,15}/status/[0-9]+([?][A-Za-z0-9_=&%.-]*)?$' then
    raise exception 'Invalid X post URL';
  end if;
  canonical:=split_part(post,'?',1);
  canonical:=regexp_replace(canonical,'^https://(www\.)?(x\.com|twitter\.com)/','https://x.com/');
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text||target_event::text,0));
  select * into existing from shuri_gacha.profile_share_missions s where s.user_id=uid and s.event_id=target_event for update;
  if found then
    if existing.status<>'rejected' then raise exception 'Already submitted'; end if;
    update shuri_gacha.profile_share_missions set post_url=canonical,status='pending',admin_note=null,
      reviewed_at=null,reviewed_by=null,submitted_at=now() where id=existing.id;
  else
    insert into shuri_gacha.profile_share_missions(user_id,event_id,post_url) values(uid,target_event,canonical);
  end if;
end; $$;

create or replace function public.shuri_admin_list_profile_shares()
returns table(submission_id uuid,event_title text,reality_name text,post_url text,status text,admin_note text,submitted_at timestamptz,claimed boolean)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.shuri_is_gift_mission_admin() then raise exception 'Forbidden'; end if;
  return query select s.id,e.title,p.reality_name,s.post_url,s.status,s.admin_note,s.submitted_at,s.reward_claimed_at is not null
    from shuri_gacha.profile_share_missions s join shuri_gacha.events e on e.id=s.event_id
    left join shuri_gacha.profiles p on p.user_id=s.user_id order by s.submitted_at desc;
end; $$;

create or replace function public.shuri_admin_review_profile_share(target_submission uuid,decision text,note text)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); s shuri_gacha.profile_share_missions%rowtype;
begin
  if not public.shuri_is_gift_mission_admin() then raise exception 'Forbidden'; end if;
  if decision is null or decision not in ('approved','rejected') then raise exception 'Invalid decision'; end if;
  select * into s from shuri_gacha.profile_share_missions m where m.id=target_submission for update;
  if not found or s.status<>'pending' then raise exception 'Submission not pending'; end if;
  update shuri_gacha.profile_share_missions set status=decision,admin_note=nullif(left(coalesce(note,''),500),''),
    reviewed_at=now(),reviewed_by=uid where id=s.id;
end; $$;

create or replace function public.shuri_claim_profile_share(target_submission uuid)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); s shuri_gacha.profile_share_missions%rowtype;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select * into s from shuri_gacha.profile_share_missions m where m.id=target_submission and m.user_id=uid for update;
  if not found or s.status<>'approved' then raise exception 'Reward not available'; end if;
  if s.reward_claimed_at is not null then raise exception 'Reward already claimed'; end if;
  update shuri_gacha.profile_share_missions set reward_claimed_at=now() where id=s.id;
  perform shuri_gacha.credit_mission_ticket(uid);
end; $$;

revoke all on function public.shuri_save_profile_customization(text,uuid[]),public.shuri_get_profile_customization(),
  public.shuri_get_my_profile_share_missions(),public.shuri_submit_profile_share(uuid,text),
  public.shuri_admin_list_profile_shares(),public.shuri_admin_review_profile_share(uuid,text,text),
  public.shuri_claim_profile_share(uuid) from public,anon;
grant execute on function public.shuri_save_profile_customization(text,uuid[]),public.shuri_get_profile_customization(),
  public.shuri_get_my_profile_share_missions(),public.shuri_submit_profile_share(uuid,text),
  public.shuri_admin_list_profile_shares(),public.shuri_admin_review_profile_share(uuid,text,text),
  public.shuri_claim_profile_share(uuid) to authenticated;
