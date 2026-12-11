alter table public.ledgers
  add column description text check (description is null or char_length(description) <= 200),
  add column monthly_budget_minor bigint check (monthly_budget_minor is null or monthly_budget_minor >= 0);

create unique index ledgers_category_name_unique
  on public.ledgers (owner_id, category_type, lower(name))
  where kind = 'category' and archived_at is null;
