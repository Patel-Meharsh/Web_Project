-- Per-member friend lifecycle state. Clearing or removing a chat must never mutate
-- shared entries, balances, or another member's view of the ledger.
alter table public.ledger_members
  add column if not exists cleared_at timestamptz,
  add column if not exists archived_at timestamptz,
  add column if not exists invite_pending boolean not null default false;

update public.ledger_members m
set invite_pending = true
from public.profiles p
left join public."user" u on u.id = p.id
where m.profile_id = p.id
  and exists (
    select 1
    from public.invites i
    where i.ledger_id = m.ledger_id
      and i.invitee_phone = regexp_replace(coalesce(p.phone, u."phoneNumber", ''), '[^0-9]', '', 'g')
  );

create index if not exists ledger_members_active_profile_idx
  on public.ledger_members (profile_id, ledger_id)
  where archived_at is null;
