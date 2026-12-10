alter table public.profiles
  add column onboarding_completed boolean not null default false,
  add column consent_at timestamptz;

-- Existing accounts have already passed sign-in; do not force them through first-run setup.
update public.profiles set onboarding_completed = true;

alter table public.ledgers
  add column category_type text check (category_type in ('inflow', 'outflow', 'savings'));

create index ledgers_owner_category_type_idx
  on public.ledgers (owner_id, category_type)
  where kind = 'category';
