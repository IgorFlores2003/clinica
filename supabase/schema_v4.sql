-- Parte 4: perfil da psicóloga, compromissos na agenda, repetição personalizada, trava de "Realizada".

-- 1) Perfil profissional (usado no app e nos documentos impressos)
create table psychologist_profile (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references auth.users on delete restrict,
  full_name text not null, crp text, email text, phone text,
  photo text check (photo is null or (photo like 'data:image/jpeg;base64,%' and length(photo) < 400000)),
  updated_at timestamptz not null default now()
);
alter table psychologist_profile enable row level security;
alter table psychologist_profile force row level security;
create policy "own rows" on psychologist_profile for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "mfa required" on psychologist_profile as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok());
create trigger audit after insert or update or delete on psychologist_profile for each row execute function audit_trigger();
revoke all on psychologist_profile from anon;

-- 2) Compromissos: mesma tabela das sessões, com título no lugar do paciente. Nunca geram cobrança.
alter table appointments alter column patient_id drop not null;
alter table appointments add column title text, add column color text check (color ~ '^#[0-9a-f]{6}$');
alter table appointments add constraint appointments_patient_or_title check ((patient_id is null) <> (title is null));
alter table appointments add constraint appointments_commitment_status check (patient_id is not null or status = 'scheduled');
alter table appointment_series alter column patient_id drop not null;
alter table appointment_series add column title text, add column color text check (color ~ '^#[0-9a-f]{6}$');
alter table appointment_series add constraint series_patient_or_title check ((patient_id is null) <> (title is null));

-- 3) Repetição personalizada: rule = {"interval":2,"unit":"week","weekdays":[1,3],"monthlyBy":"date"}
alter table appointment_series add column rule jsonb;
alter table appointment_series drop constraint appointment_series_frequency_check;
alter table appointment_series add constraint appointment_series_frequency_check
  check (frequency in ('none','weekly','biweekly','monthly','custom'));
alter table appointment_series add constraint series_custom_rule check (frequency <> 'custom' or rule is not null);

-- 4) Só pode ficar "Realizada" depois que o horário da sessão chegar
create or replace function block_future_done() returns trigger language plpgsql as $$
begin
  if new.status = 'confirmed' and new.start_at > now() then
    raise exception 'Esta sessão ainda não aconteceu, então não pode ficar como realizada.';
  end if;
  return new;
end $$;
create trigger appt_block_future before insert or update of status, start_at on appointments
  for each row execute function block_future_done();
