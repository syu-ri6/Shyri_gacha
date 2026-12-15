-- Existing approvals were paid immediately by the previous review function.
do $$ begin
  if not exists(select 1 from information_schema.columns where table_schema='shuri_gacha'
    and table_name='gift_mission_submissions' and column_name='reward_claimed_at') then
    alter table shuri_gacha.gift_mission_submissions add column reward_claimed_at timestamptz;
    update shuri_gacha.gift_mission_submissions set reward_claimed_at=coalesce(reviewed_at,updated_at,now())
    where status='approved';
  end if;
end $$;

create or replace function public.shuri_admin_review_gift_mission(target_submission uuid, decision text, review_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid(); submission shuri_gacha.gift_mission_submissions%rowtype;
begin
  if uid is null or not exists(select 1 from shuri_gacha.admins a where a.user_id=uid) then raise exception 'Forbidden'; end if;
  if decision is null or decision not in ('approved','rejected') then raise exception 'Invalid review decision'; end if;
  select * into submission from shuri_gacha.gift_mission_submissions s where s.id=target_submission for update;
  if not found then raise exception 'Submission not found'; end if;
  if submission.status<>'pending' then raise exception 'Submission has already been reviewed'; end if;
  if decision='approved' and not exists(select 1 from shuri_gacha.profiles p where p.user_id=submission.user_id and p.verification_status='verified') then
    raise exception 'User not verified';
  end if;
  update shuri_gacha.gift_mission_submissions s set status=decision,reviewed_at=now(),reviewed_by=uid,
    admin_note=nullif(left(coalesce(review_note,''),500),''),updated_at=now()
  where s.id=target_submission;
end; $$;

create or replace function public.shuri_get_my_gift_rewards()
returns table(submission_id uuid,kind text,reviewed_at timestamptz,claimed boolean)
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  return query select s.id,s.kind,s.reviewed_at,s.reward_claimed_at is not null
    from shuri_gacha.gift_mission_submissions s where s.user_id=uid and s.status='approved'
    order by s.reviewed_at desc,s.id;
end; $$;

create or replace function public.shuri_claim_gift_reward(target_submission uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid(); submission shuri_gacha.gift_mission_submissions%rowtype;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select * into submission from shuri_gacha.gift_mission_submissions s
    where s.id=target_submission and s.user_id=uid for update;
  if not found or submission.status<>'approved' then raise exception 'Reward not available'; end if;
  if submission.reward_claimed_at is not null then raise exception 'Reward already claimed'; end if;
  update shuri_gacha.gift_mission_submissions set reward_claimed_at=now(),updated_at=now() where id=submission.id;
  insert into shuri_gacha.ticket_wallets(user_id,balance) values(uid,1)
    on conflict(user_id) do update set balance=shuri_gacha.ticket_wallets.balance+1,updated_at=now();
  insert into shuri_gacha.ticket_ledger(user_id,delta,reason,draw_id) values(uid,1,'adjustment',null);
end; $$;

revoke all on function public.shuri_get_my_gift_rewards(),public.shuri_claim_gift_reward(uuid),
  public.shuri_admin_review_gift_mission(uuid,text,text) from public,anon;
grant execute on function public.shuri_get_my_gift_rewards(),public.shuri_claim_gift_reward(uuid),
  public.shuri_admin_review_gift_mission(uuid,text,text) to authenticated;
