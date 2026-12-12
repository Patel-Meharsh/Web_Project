alter table public.profiles
  add column if not exists upi_id text;

alter table public.profiles
  add constraint profiles_upi_id_length_check
  check (upi_id is null or char_length(upi_id) between 3 and 100);
