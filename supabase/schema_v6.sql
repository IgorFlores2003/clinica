-- Parte 6: autorização do Google Agenda, criptografada no navegador com a senha do cofre.
create table google_connections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references auth.users on delete restrict,
  token_enc text not null,
  updated_at timestamptz not null default now()
);
alter table google_connections enable row level security;
alter table google_connections force row level security;
create policy "own rows" on google_connections for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "mfa required" on google_connections as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok());
create trigger audit after insert or update or delete on google_connections for each row execute function audit_trigger();
revoke all on google_connections from anon;
