-- Clínica — schema inicial. Rode no SQL Editor do Supabase.
-- Segurança: RLS ativo em TODAS as tabelas; cada linha pertence a um único usuário (a psicóloga).
create extension if not exists pgcrypto;

create table patients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete restrict,
  full_name text not null,
  birth_date date not null,
  cpf text not null,
  rg text,
  address text not null,
  email text not null,
  phone text not null,
  emergency_name text not null,
  emergency_relation text not null,
  emergency_phone text not null,
  session_price numeric(10,2) not null check (session_price >= 0),
  cancel_price numeric(10,2) not null check (cancel_price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Série recorrente de sessões (ex.: toda terça 14h, semanal/quinzenal/mensal)
create table appointment_series (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete restrict,
  patient_id uuid not null references patients on delete restrict,
  start_at timestamptz not null,
  duration_min int not null default 50,
  frequency text not null check (frequency in ('none','weekly','biweekly','monthly')),
  until date,
  created_at timestamptz not null default now()
);

-- Ocorrências materializadas. status: scheduled(azul) confirmed(verde) no_show(amarelo, cobra) cancelled(vermelho, sem cobrança)
create table appointments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete restrict,
  patient_id uuid not null references patients on delete restrict,
  series_id uuid references appointment_series on delete set null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled','confirmed','no_show','cancelled')),
  price numeric(10,2),            -- valor congelado ao mudar o status (confirmed/no_show)
  paid boolean not null default false,
  created_at timestamptz not null default now()
);
create index on appointments (owner_id, start_at);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete restrict,
  description text not null,
  amount numeric(10,2) not null check (amount >= 0),
  due_date date not null,
  recurring text not null default 'none' check (recurring in ('none','monthly','yearly')),
  paid boolean not null default false,
  created_at timestamptz not null default now()
);

-- RLS
do $$ declare t text; begin
  foreach t in array array['patients','appointment_series','appointments','expenses'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy "own rows" on %I for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
  end loop;
end $$;
-- Sem acesso anônimo a nada:
revoke all on all tables in schema public from anon;

-- Cobrança automática ao mudar status
create or replace function set_appointment_price() returns trigger language plpgsql as $$
begin
  if new.status = 'confirmed' then
    select session_price into new.price from patients where id = new.patient_id;
  elsif new.status = 'no_show' then
    select cancel_price into new.price from patients where id = new.patient_id;
  else
    new.price := null;
  end if;
  return new;
end $$;
create trigger appt_price before insert or update of status on appointments
  for each row execute function set_appointment_price();
