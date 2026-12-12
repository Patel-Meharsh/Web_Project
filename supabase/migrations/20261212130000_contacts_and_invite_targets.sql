alter table public.invites
  add column invitee_phone text,
  add column invitee_name text;

create index invites_expires_at_idx on public.invites (expires_at);
