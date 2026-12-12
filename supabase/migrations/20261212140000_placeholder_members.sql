alter table public.profiles
  add column is_placeholder boolean not null default false;

create index profiles_placeholder_phone_idx
  on public.profiles (phone)
  where is_placeholder = true;
