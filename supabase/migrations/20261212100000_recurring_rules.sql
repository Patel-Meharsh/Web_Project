-- Recurring transaction rules and historical entry linkage.
create table public.recurring_rules (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null references public.profiles(id) on delete cascade,
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  kind text not null check (kind in ('inflow', 'outflow')),
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  note text check (note is null or char_length(note) <= 2000),
  schedule jsonb not null,
  timezone text not null,
  start_date date not null,
  end_date date,
  occurrence_limit integer check (occurrence_limit is null or occurrence_limit > 0),
  occurrences_created integer not null default 0 check (occurrences_created >= 0),
  next_run_at timestamptz,
  status text not null default 'active' check (status in ('active', 'paused', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index recurring_rules_due_idx on public.recurring_rules(next_run_at)
  where status = 'active' and next_run_at is not null;
create index recurring_rules_owner_idx on public.recurring_rules(owner_id, status, next_run_at);

-- Keep a historical rule identifier on entries even after a rule is deleted. It is deliberately
-- not a foreign key: deleting a rule must never delete or detach its past transactions.
alter table public.entries
  add column recurring_rule_id uuid,
  add column recurring_occurrence_at timestamptz;
create unique index entries_recurring_occurrence_key
  on public.entries(recurring_rule_id, recurring_occurrence_at)
  where recurring_rule_id is not null and recurring_occurrence_at is not null;
create index entries_recurring_rule_idx on public.entries(recurring_rule_id)
  where recurring_rule_id is not null;

alter table public.recurring_rules enable row level security;
revoke all on public.recurring_rules from anon, authenticated;
