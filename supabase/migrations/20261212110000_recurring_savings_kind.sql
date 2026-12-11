-- Savings are a first-class personal transaction kind, including recurring SIP entries.
alter table public.entries drop constraint if exists entries_kind_check;
alter table public.entries add constraint entries_kind_check
  check (kind in ('inflow', 'outflow', 'saving', 'expense', 'settlement', 'note', 'system'));
alter table public.recurring_rules drop constraint if exists recurring_rules_kind_check;
alter table public.recurring_rules add constraint recurring_rules_kind_check
  check (kind in ('inflow', 'outflow', 'saving'));
