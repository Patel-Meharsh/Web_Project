-- App data (architecture §7). Amounts are bigint minor units. apps/api is the only reader and
-- writer: RLS is enabled everywhere with no policies for anon/authenticated (architecture §8).

create table public.profiles (
  id text primary key references public."user" (id) on delete cascade,
  name text not null,
  phone text,
  avatar_url text,
  default_currency text not null default 'INR' check (default_currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now()
);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null references public.profiles (id) on delete cascade,
  profile_id text references public.profiles (id) on delete set null,
  phone text,
  display_name text not null,
  created_at timestamptz not null default now(),
  check (profile_id is not null or phone is not null)
);
create unique index contacts_owner_profile_key on public.contacts (owner_id, profile_id)
  where profile_id is not null;
create unique index contacts_owner_phone_key on public.contacts (owner_id, phone)
  where phone is not null;
create index contacts_profile_id_idx on public.contacts (profile_id);

create table public.ledgers (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('category', 'friend', 'group')),
  name text not null check (char_length(name) between 1 and 80),
  icon text,
  color text,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  owner_id text not null references public.profiles (id),
  archived_at timestamptz,
  last_entry_at timestamptz,
  created_at timestamptz not null default now()
);
create index ledgers_owner_id_idx on public.ledgers (owner_id);

create table public.ledger_members (
  ledger_id uuid not null references public.ledgers (id) on delete cascade,
  profile_id text not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  last_read_at timestamptz not null default now(),
  muted boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (ledger_id, profile_id)
);
-- Chat list: all ledgers of one member.
create index ledger_members_profile_id_idx on public.ledger_members (profile_id, ledger_id);

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  ledger_id uuid not null references public.ledgers (id) on delete cascade,
  kind text not null
    check (kind in ('inflow', 'outflow', 'expense', 'settlement', 'note', 'system')),
  amount_minor bigint not null check (amount_minor >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  occurred_at timestamptz not null,
  note text check (char_length(note) <= 2000),
  category_tag text check (char_length(category_tag) <= 40),
  created_by text not null references public.profiles (id),
  idempotency_key text not null unique check (char_length(idempotency_key) between 8 and 64),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
-- Thread paging (newest first by seq) and the chat-list "last entry" lookup.
create index entries_ledger_seq_idx on public.entries (ledger_id, seq desc)
  where deleted_at is null;
-- Unread counts: entries after a member's last_read_at.
create index entries_ledger_created_at_idx on public.entries (ledger_id, created_at)
  where deleted_at is null;
create index entries_created_by_idx on public.entries (created_by);

create table public.entry_shares (
  entry_id uuid not null references public.entries (id) on delete cascade,
  profile_id text not null references public.profiles (id),
  paid_minor bigint not null default 0 check (paid_minor >= 0),
  owed_minor bigint not null default 0 check (owed_minor >= 0),
  primary key (entry_id, profile_id)
);
create index entry_shares_profile_id_idx on public.entry_shares (profile_id);

create table public.entry_revisions (
  entry_id uuid not null references public.entries (id) on delete cascade,
  version integer not null,
  snapshot jsonb not null,
  edited_by text not null references public.profiles (id),
  edited_at timestamptz not null default now(),
  primary key (entry_id, version)
);
create index entry_revisions_edited_by_idx on public.entry_revisions (edited_by);

-- Rows are created when the API issues an upload URL (entry_id null) and linked on entry create.
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  ledger_id uuid not null references public.ledgers (id) on delete cascade,
  entry_id uuid references public.entries (id) on delete cascade,
  storage_path text not null unique,
  mime text not null,
  size bigint not null check (size > 0),
  width integer,
  height integer,
  uploaded_by text not null references public.profiles (id),
  created_at timestamptz not null default now()
);
create index attachments_entry_id_idx on public.attachments (entry_id);
create index attachments_ledger_id_idx on public.attachments (ledger_id);
create index attachments_uploaded_by_idx on public.attachments (uploaded_by);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  ledger_id uuid not null references public.ledgers (id) on delete cascade,
  code text not null unique,
  created_by text not null references public.profiles (id),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index invites_ledger_id_idx on public.invites (ledger_id);
create index invites_created_by_idx on public.invites (created_by);

create table public.push_tokens (
  profile_id text not null references public.profiles (id) on delete cascade,
  token text not null,
  platform text not null check (platform in ('ios', 'android', 'web')),
  updated_at timestamptz not null default now(),
  primary key (profile_id, token)
);
create unique index push_tokens_token_key on public.push_tokens (token);

-- Invariant 1: for expense and settlement entries, sum(paid) = sum(owed) = amount.
-- Deferred to commit so the entry and its shares can be written in any order.
create function public.check_entry_shares() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target uuid;
  e record;
  paid bigint;
  owed bigint;
begin
  if tg_table_name = 'entries' then
    target := new.id;
  elsif tg_op = 'DELETE' then
    target := old.entry_id;
  else
    target := new.entry_id;
  end if;

  select kind, amount_minor into e from public.entries where id = target;
  if not found or e.kind not in ('expense', 'settlement') then
    return null;
  end if;

  select coalesce(sum(paid_minor), 0), coalesce(sum(owed_minor), 0)
    into paid, owed
    from public.entry_shares where entry_id = target;

  if paid <> e.amount_minor or owed <> e.amount_minor then
    raise exception 'entry % shares do not add up: paid %, owed %, amount %',
      target, paid, owed, e.amount_minor
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

create constraint trigger entries_shares_balanced
  after insert or update of amount_minor, kind on public.entries
  deferrable initially deferred
  for each row execute function public.check_entry_shares();

create constraint trigger entry_shares_balanced
  after insert or update or delete on public.entry_shares
  deferrable initially deferred
  for each row execute function public.check_entry_shares();

revoke execute on function public.check_entry_shares() from public, anon, authenticated;

-- Net balance per member: positive = is owed, negative = owes. Sums to zero per ledger.
create view public.ledger_balances
with (security_invoker = true)
as
select
  e.ledger_id,
  s.profile_id,
  sum(s.paid_minor - s.owed_minor)::bigint as balance_minor
from public.entry_shares s
join public.entries e on e.id = s.entry_id
where e.deleted_at is null
group by e.ledger_id, s.profile_id;

alter table public.profiles enable row level security;
alter table public.contacts enable row level security;
alter table public.ledgers enable row level security;
alter table public.ledger_members enable row level security;
alter table public.entries enable row level security;
alter table public.entry_shares enable row level security;
alter table public.entry_revisions enable row level security;
alter table public.attachments enable row level security;
alter table public.invites enable row level security;
alter table public.push_tokens enable row level security;

revoke all on
  public.profiles, public.contacts, public.ledgers, public.ledger_members, public.entries,
  public.entry_shares, public.entry_revisions, public.attachments, public.invites,
  public.push_tokens, public.ledger_balances
  from anon, authenticated;

-- Private bucket; the API issues signed upload/read URLs after a membership check.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'attachments',
  'attachments',
  false,
  20971520,
  array['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'application/pdf']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
