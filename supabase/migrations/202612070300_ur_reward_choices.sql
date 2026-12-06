create table if not exists shuri_gacha.ur_reward_choices (
  draw_id uuid not null references shuri_gacha.draws(id) on delete cascade,
  result_position smallint not null check (result_position between 1 and 10),
  user_id uuid not null,
  selected_choice text not null check (selected_choice in ('チェキ券','あなたへの動画メッセージ')),
  status text not null default 'pending' check (status in ('pending','completed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (draw_id,result_position)
);

create index if not exists ur_reward_choices_status_created_idx
  on shuri_gacha.ur_reward_choices(status,created_at desc);

alter table shuri_gacha.ur_reward_choices enable row level security;
revoke all on shuri_gacha.ur_reward_choices from public,anon,authenticated;

create or replace function public.shuri_submit_ur_reward_choice(
  target_draw uuid,
  target_position smallint,
  selected_choice text
) returns void
language plpgsql security definer set search_path to ''
as $$
declare
  uid uuid := auth.uid();
  existing_choice text;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if selected_choice not in ('チェキ券','あなたへの動画メッセージ') then
    raise exception 'Invalid UR reward choice';
  end if;
  if not exists (
    select 1
    from shuri_gacha.draws d
    join shuri_gacha.draw_items di on di.draw_id=d.id and di.position=target_position
    join shuri_gacha.prizes p on p.id=di.prize_id and p.event_id=d.event_id
    where d.id=target_draw and d.user_id=uid and p.rarity='UR'
  ) then raise exception 'UR draw not found'; end if;

  insert into shuri_gacha.ur_reward_choices(draw_id,result_position,user_id,selected_choice)
  values(target_draw,target_position,uid,selected_choice)
  on conflict (draw_id,result_position) do nothing;

  select c.selected_choice into existing_choice
  from shuri_gacha.ur_reward_choices c
  where c.draw_id=target_draw and c.result_position=target_position and c.user_id=uid;
  if existing_choice is distinct from selected_choice then
    raise exception 'UR reward choice has already been submitted';
  end if;
end; $$;

create or replace function public.shuri_admin_list_ur_reward_choices()
returns table(
  draw_id uuid,
  result_position smallint,
  reality_name text,
  selected_choice text,
  prize_title text,
  event_title text,
  selected_at timestamptz,
  status text,
  completed_at timestamptz
)
language plpgsql security definer set search_path to ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not exists(select 1 from shuri_gacha.admins a where a.user_id=uid) then
    raise exception 'Forbidden';
  end if;
  return query
  select c.draw_id,c.result_position,pr.reality_name,c.selected_choice,p.title,e.title,c.created_at,c.status,c.completed_at
  from shuri_gacha.ur_reward_choices c
  join shuri_gacha.draws d on d.id=c.draw_id
  join shuri_gacha.profiles pr on pr.user_id=c.user_id
  join shuri_gacha.draw_items di on di.draw_id=c.draw_id and di.position=c.result_position
  join shuri_gacha.prizes p on p.id=di.prize_id
  join shuri_gacha.events e on e.id=d.event_id
  order by (c.status='pending') desc,c.created_at desc;
end; $$;

create or replace function public.shuri_admin_set_ur_reward_status(
  target_draw uuid,
  target_position smallint,
  new_status text
) returns void
language plpgsql security definer set search_path to ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not exists(select 1 from shuri_gacha.admins a where a.user_id=uid) then
    raise exception 'Forbidden';
  end if;
  if new_status not in ('pending','completed') then raise exception 'Invalid status'; end if;
  update shuri_gacha.ur_reward_choices c
  set status=new_status,completed_at=case when new_status='completed' then now() else null end
  where c.draw_id=target_draw and c.result_position=target_position;
  if not found then raise exception 'UR reward choice not found'; end if;
end; $$;

revoke all on function public.shuri_submit_ur_reward_choice(uuid,smallint,text) from public,anon;
revoke all on function public.shuri_admin_list_ur_reward_choices() from public,anon;
revoke all on function public.shuri_admin_set_ur_reward_status(uuid,smallint,text) from public,anon;
grant execute on function public.shuri_submit_ur_reward_choice(uuid,smallint,text) to authenticated;
grant execute on function public.shuri_admin_list_ur_reward_choices() to authenticated;
grant execute on function public.shuri_admin_set_ur_reward_status(uuid,smallint,text) to authenticated;
