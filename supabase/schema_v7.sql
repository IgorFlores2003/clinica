-- Parte 7: o que cada item da agenda tinha na última sincronização com o Google, para saber de que lado veio a mudança.
-- Sem auditoria: é controle técnico, atualizado sozinho a cada sincronização.
create table google_sync (
  appointment_id uuid primary key references appointments on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users on delete restrict,
  state text not null
);
alter table google_sync enable row level security;
alter table google_sync force row level security;
create policy "own rows" on google_sync for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "mfa required" on google_sync as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok());
revoke all on google_sync from anon;
