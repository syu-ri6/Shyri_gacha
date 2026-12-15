-- Preserve all trial draws, redemptions and event timestamps.
create or replace function public.shuri_can_read_reward_object(object_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    exists(select 1 from shuri_gacha.admins a where a.user_id=auth.uid())
    or exists(
      select 1 from shuri_gacha.draws d
      join shuri_gacha.draw_items di on di.draw_id=d.id
      join shuri_gacha.prizes p on p.id=di.prize_id
      where d.user_id=auth.uid() and (p.download_path=object_path or p.card_image_path=object_path)
    )
    or exists(select 1 from shuri_gacha.sp_shop_redemptions r
      join shuri_gacha.sp_shop_items s on s.id=r.item_id
      where r.user_id=auth.uid() and s.reward_path=object_path)
  );
$$;
revoke all on function public.shuri_can_read_reward_object(text) from public,anon;
grant execute on function public.shuri_can_read_reward_object(text) to authenticated;

-- Policies must not directly query the private application tables.
drop policy if exists shuri_gacha_owned_assets_select on storage.objects;
drop policy if exists shuri_gacha_shop_reward_select on storage.objects;
create policy shuri_gacha_owned_assets_select on storage.objects for select to authenticated
using (bucket_id='shuri-gacha-assets' and public.shuri_can_read_reward_object(name));

create or replace function public.shuri_get_active_sp_shop()
returns table(id uuid,event_id uuid,event_title text,title text,description text,cost bigint,reward_kind text)
language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Not authenticated'; end if;
 return query select s.id,s.event_id,e.title,s.title,s.description,s.cost,s.reward_kind
 from shuri_gacha.sp_shop_items s join shuri_gacha.events e on e.id=s.event_id
 where e.status='active' and s.is_active and not exists(
   select 1 from shuri_gacha.sp_shop_redemptions r where r.user_id=uid and r.item_id=s.id
 ) order by s.sort_order,s.created_at;
end; $$;

-- Serialize exchanges for the same user and item. Existing trial records stay intact.
create or replace function shuri_gacha.prevent_repeat_shop_redemption()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text||':'||new.item_id::text,0));
 if exists(select 1 from shuri_gacha.sp_shop_redemptions r where r.user_id=new.user_id and r.item_id=new.item_id) then
   raise exception 'この景品は交換済みです';
 end if;
 return new;
end; $$;
revoke all on function shuri_gacha.prevent_repeat_shop_redemption() from public,anon,authenticated;
drop trigger if exists prevent_repeat_shop_redemption on shuri_gacha.sp_shop_redemptions;
create trigger prevent_repeat_shop_redemption before insert on shuri_gacha.sp_shop_redemptions
for each row execute function shuri_gacha.prevent_repeat_shop_redemption();

-- Only the active event contributes to the current collection catalog.
create or replace function public.shuri_get_collection_catalog()
returns table(event_id uuid,event_title text,event_status text,prize_id uuid,prize_title text,rarity text,is_secret boolean,owned boolean,obtained_count bigint,first_obtained_at timestamptz,card_image_url text,download_url text,download_kind text,card_image_path text,download_path text)
language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Not authenticated'; end if;
 return query with owned_items as (
   select d.event_id,di.prize_id,count(*)::bigint as n,min(di.created_at) as first_at
   from shuri_gacha.draws d join shuri_gacha.draw_items di on di.draw_id=d.id
   where d.user_id=uid group by d.event_id,di.prize_id
 )
 select e.id,e.title,e.status,p.id,case when p.is_secret and o.prize_id is null then '???' else p.title end,
 p.rarity,p.is_secret,o.prize_id is not null,coalesce(o.n,0),o.first_at,
 case when o.prize_id is not null then p.card_image_url end,
 case when o.prize_id is not null then p.download_url end,
 case when o.prize_id is not null then p.download_kind end,
 case when o.prize_id is not null then p.card_image_path end,
 case when o.prize_id is not null then p.download_path end
 from shuri_gacha.events e join shuri_gacha.prizes p on p.event_id=e.id
 left join owned_items o on o.event_id=e.id and o.prize_id=p.id
 where e.status='active'
 order by e.created_at desc,case p.rarity when 'N' then 1 when 'R' then 2 when 'SR' then 3 when 'SSR' then 4 else 5 end,p.created_at;
end; $$;
revoke all on function public.shuri_get_collection_catalog() from public,anon;
revoke all on function public.shuri_get_active_sp_shop() from public,anon;
grant execute on function public.shuri_get_collection_catalog(),public.shuri_get_active_sp_shop() to authenticated;
