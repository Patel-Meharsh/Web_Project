alter table public.ledgers
  add column description text check (description is null or char_length(description) <= 200),
  add column monthly_budget_minor bigint check (monthly_budget_minor is null or monthly_budget_minor >= 0);

create unique index ledgers_category_name_unique
  on public.ledgers (owner_id, category_type, lower(name))
  where kind = 'category' and archived_at is null;

create table public.category_budget_alerts (
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  period_start date not null,
  threshold smallint not null check (threshold in (80, 100)),
  created_at timestamptz not null default now(),
  primary key (ledger_id, period_start, threshold)
);
alter table public.category_budget_alerts enable row level security;
revoke all on public.category_budget_alerts from anon, authenticated;

create table public.category_budget_history (
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  effective_from date not null,
  monthly_budget_minor bigint not null check (monthly_budget_minor >= 0),
  created_at timestamptz not null default now(),
  primary key (ledger_id, effective_from)
);
alter table public.category_budget_history enable row level security;
revoke all on public.category_budget_history from anon, authenticated;
