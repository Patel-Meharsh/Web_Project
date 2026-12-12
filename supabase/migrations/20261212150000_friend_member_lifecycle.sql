-- Per-member friend lifecycle state. Clearing or removing a chat must never mutate
-- shared entries, balances, or another member's view of the ledger.
alter table public.ledger_members
  add column if not exists cleared_at timestamptz,
  add column if not exists archived_at timestamptz,
  add column if not exists invite_pending boolean not null default false;

create index if not exists ledger_members_active_profile_idx
  on public.ledger_members (profile_id, ledger_id)
  where archived_at is null;
