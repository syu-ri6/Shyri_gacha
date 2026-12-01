-- SP SHOP + redeemed-only reward assets
create table if not exists shuri_gacha.sp_shop_items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references shuri_gacha.events(id) on delete cascade,
  title text not null,
  description text,
  cost bigint not null check (cost > 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  reward_path text,
  reward_kind text,
  created_at timestamptz not null default now()
);

create table if not exists shuri_gacha.sp_shop_redemptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  event_id uuid not null references shuri_gacha.events(id) on delete cascade,
  item_id uuid not null references shuri_gacha.sp_shop_items(id) on delete restrict,
  cost bigint not null,
  created_at timestamptz not null default now()
);

alter table shuri_gacha.sp_shop_items add column if not exists reward_path text;
alter table shuri_gacha.sp_shop_items add column if not exists reward_kind text;
alter table shuri_gacha.sp_shop_items drop constraint if exists sp_shop_items_reward_kind_check;
alter table shuri_gacha.sp_shop_items add constraint sp_shop_items_reward_kind_check
check (reward_kind is null or reward_kind in ('audio','image','video','file'));

create index if not exists sp_shop_items_event_idx on shuri_gacha.sp_shop_items(event_id,is_active,sort_order,created_at);
create index if not exists sp_shop_redemptions_user_event_idx on shuri_gacha.sp_shop_redemptions(user_id,event_id,created_at desc);

alter table shuri_gacha.sp_shop_items enable row level security;
alter table shuri_gacha.sp_shop_redemptions enable row level security;
revoke all on shuri_gacha.sp_shop_items from public,anon,authenticated;
revoke all on shuri_gacha.sp_shop_redemptions from public,anon,authenticated;

drop policy if exists shuri_gacha_shop_reward_select on storage.objects;
create policy shuri_gacha_shop_reward_select
on storage.objects for select to authenticated
using (
  bucket_id='shuri-gacha-assets'
  and split_part(storage.objects.name,'/',1)='shop'
  and (
    exists(select 1 from shuri_gacha.admins a where a.user_id=auth.uid())
    or exists(
      select 1 from shuri_gacha.sp_shop_redemptions r
      where r.user_id=auth.uid()
        and r.item_id::text=split_part(storage.objects.name,'/',2)
    )
  )
);

create or replace function public.shuri_admin_list_sp_shop_items(target_event uuid)
returns table(id uuid,event_id uuid,title text,description text,cost bigint,is_active boolean,sort_order integer,reward_path text,reward_kind text,created_at timestamptz)
language plpgsql security definer set search_path to ''
as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select 1 from shuri_gacha.admins a where a.user_id=uid) then raise exception 'Forbidden'; end if;
 return query
 select s.id,s.event_id,s.title,s.description,s.cost,s.is_active,s.sort_order,s.reward_path,s.reward_kind,s.created_at
 from shuri_gacha.sp_shop_items s where s.event_id=target_event order by s.sort_order,s.created_at;
end; $$;

create or replace function public.shuri_admin_create_sp_shop_item(target_event uuid,item_title text,item_description text,item_cost bigint)
returns uuid language plpgsql security definer set search_path to ''
as $$
declare uid uuid:=auth.uid(); new_id uuid;
begin
 if uid is null or not exists(select 1 from shuri_gacha.admins a where a.user_id=uid) then raise exception 'Forbidden'; end if;
 if not exists(select 1 from shuri_gacha.events e where e.id=target_event) then raise exception 'Event not found'; end if;
 if btrim(item_title)='' or char_length(btrim(item_title))>120 then raise exception 'Invalid title'; end if;
 if item_cost is null or item_cost<=0 then raise exception 'Cost must be greater than 0'; end if;
 insert into shuri_gacha.sp_shop_items(event_id,title,description,cost)
 values(target_event,btrim(item_title),nullif(btrim(item_description),''),item_cost) returning id into new_id;
 return new_id;
end; $$;

create or replace function public.shuri_admin_set_sp_shop_item_active(target_item uuid,new_active boolean)
returns void language plpgsql security definer set search_path to ''
as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select 1 from shuri_gacha.admins a where a.user_id=uid) then raise exception 'Forbidden'; end if;
 update shuri_gacha.sp_shop_items set is_active=new_active where id=target_item;
 if not found then raise exception 'Item not found'; end if;
end; $$;

create or replace function public.shuri_admin_set_sp_shop_reward(target_item uuid,new_reward_path text,new_reward_kind text)
returns void language plpgsql security definer set search_path to ''
as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select 1 from shuri_gacha.admins a where a.user_id=uid) then raise exception 'Forbidden'; end if;
 if new_reward_kind is not null and new_reward_kind not in ('audio','image','video','file') then raise exception 'Invalid reward kind'; end if;
 update shuri_gacha.sp_shop_items
 set reward_path=nullif(btrim(new_reward_path),''),reward_kind=new_reward_kind
 where id=target_item;
 if not found then raise exception 'Item not found'; end if;
end; $$;

create or replace function public.shuri_admin_delete_sp_shop_item(target_item uuid)
returns void language plpgsql security definer set search_path to ''
as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select 1 from shuri_gacha.admins a where a.user_id=uid) then raise exception 'Forbidden'; end if;
 if exists(select 1 from shuri_gacha.sp_shop_redemptions r where r.item_id=target_item) then raise exception 'Redeemed items cannot be deleted; disable it instead'; end if;
 delete from shuri_gacha.sp_shop_items where id=target_item;
end; $$;

create or replace function public.shuri_get_active_sp_shop()
returns table(id uuid,event_id uuid,event_title text,title text,description text,cost bigint,reward_kind text)
language plpgsql security definer set search_path to ''
as $$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Not authenticated'; end if;
 return query
 select s.id,s.event_id,e.title,s.title,s.description,s.cost,s.reward_kind
 from shuri_gacha.sp_shop_items s join shuri_gacha.events e on e.id=s.event_id
 where e.status='active' and s.is_active=true order by s.sort_order,s.created_at;
end; $$;

create or replace function public.shuri_get_my_sp_shop_redemptions()
returns table(redemption_id uuid,item_id uuid,event_id uuid,item_title text,cost bigint,reward_path text,reward_kind text,created_at timestamptz)
language plpgsql security definer set search_path to ''
as $$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Not authenticated'; end if;
 return query
 select r.id,r.item_id,r.event_id,s.title,r.cost,s.reward_path,s.reward_kind,r.created_at
 from shuri_gacha.sp_shop_redemptions r join shuri_gacha.sp_shop_items s on s.id=r.item_id
 where r.user_id=uid order by r.created_at desc;
end; $$;

create or replace function public.shuri_redeem_sp_shop_item(target_item uuid)
returns table(redemption_id uuid,item_title text,cost bigint,remaining_sp bigint)
language plpgsql security definer set search_path to ''
as $$
declare uid uuid:=auth.uid(); item_record shuri_gacha.sp_shop_items%rowtype; current_balance bigint; new_redemption uuid;
begin
 if uid is null then raise exception 'Not authenticated'; end if;
 select s.* into item_record
 from shuri_gacha.sp_shop_items s join shuri_gacha.events e on e.id=s.event_id
 where s.id=target_item and s.is_active=true and e.status='active'
 for update of s;
 if not found then raise exception 'This item is not available'; end if;

 select w.balance into current_balance
 from shuri_gacha.sp_wallets w
 where w.user_id=uid and w.event_id=item_record.event_id for update;
 current_balance:=coalesce(current_balance,0);
 if current_balance<item_record.cost then raise exception 'Not enough SP'; end if;

 update shuri_gacha.sp_wallets
 set balance=balance-item_record.cost,updated_at=now()
 where user_id=uid and event_id=item_record.event_id;

 insert into shuri_gacha.sp_ledger(user_id,event_id,delta,reason,draw_item_id)
 values(uid,item_record.event_id,-item_record.cost,'shop_exchange',null);

 insert into shuri_gacha.sp_shop_redemptions(user_id,event_id,item_id,cost)
 values(uid,item_record.event_id,item_record.id,item_record.cost)
 returning id into new_redemption;

 return query select new_redemption,item_record.title,item_record.cost,current_balance-item_record.cost;
end; $$;

revoke all on function public.shuri_admin_list_sp_shop_items(uuid) from public,anon;
revoke all on function public.shuri_admin_create_sp_shop_item(uuid,text,text,bigint) from public,anon;
revoke all on function public.shuri_admin_set_sp_shop_item_active(uuid,boolean) from public,anon;
revoke all on function public.shuri_admin_set_sp_shop_reward(uuid,text,text) from public,anon;
revoke all on function public.shuri_admin_delete_sp_shop_item(uuid) from public,anon;
revoke all on function public.shuri_get_active_sp_shop() from public,anon;
revoke all on function public.shuri_get_my_sp_shop_redemptions() from public,anon;
revoke all on function public.shuri_redeem_sp_shop_item(uuid) from public,anon;

grant execute on function public.shuri_admin_list_sp_shop_items(uuid) to authenticated;
grant execute on function public.shuri_admin_create_sp_shop_item(uuid,text,text,bigint) to authenticated;
grant execute on function public.shuri_admin_set_sp_shop_item_active(uuid,boolean) to authenticated;
grant execute on function public.shuri_admin_set_sp_shop_reward(uuid,text,text) to authenticated;
grant execute on function public.shuri_admin_delete_sp_shop_item(uuid) to authenticated;
grant execute on function public.shuri_get_active_sp_shop() to authenticated;
grant execute on function public.shuri_get_my_sp_shop_redemptions() to authenticated;
grant execute on function public.shuri_redeem_sp_shop_item(uuid) to authenticated;
