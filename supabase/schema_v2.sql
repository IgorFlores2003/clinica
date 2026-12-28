-- Parte 2: cofre criptografado, prontuário, notas, testes, documentos, despesas recorrentes.
alter table expenses add column if not exists parent_id uuid references expenses on delete cascade;

-- Salt + verificador da senha do cofre (a chave NUNCA sai do navegador)
create table vault (
  owner_id uuid primary key default auth.uid() references auth.users on delete restrict,
  salt text not null, check_enc text not null
);

-- Conteúdo sensível: sempre criptografado no cliente (AES-GCM) antes de chegar ao servidor
create table patient_records (   -- anamnese, formulação, contrato
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete restrict,
  patient_id uuid not null references patients on delete restrict,
  kind text not null check (kind in ('anamnese','formulacao','contrato')),
  content_enc text not null, updated_at timestamptz not null default now(),
  unique (patient_id, kind)
);
create table session_docs (      -- notas de sessão (privadas) e prontuário (documento legal)
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete restrict,
  patient_id uuid not null references patients on delete restrict,
  kind text not null check (kind in ('note','prontuario')),
  session_date date not null default current_date,
  content_enc text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table patient_documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete restrict,
  patient_id uuid not null references patients on delete restrict,
  name_enc text not null, path text not null, created_at timestamptz not null default now()
);

create table test_definitions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete restrict,
  name text not null, description text,
  questions jsonb not null,   -- ["texto", ...]
  options jsonb not null,     -- [{"label":"Nunca","value":0}, ...]
  scoring jsonb not null default '{}',  -- {"reverse":[idx...], "ranges":[{"min":0,"max":4,"label":"Mínimo"}]}
  created_at timestamptz not null default now()
);
create table test_assignments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete restrict,
  patient_id uuid not null references patients on delete restrict,
  test_id uuid not null references test_definitions on delete restrict,
  token uuid not null unique default gen_random_uuid(),
  status text not null default 'pending' check (status in ('pending','done')),
  answers jsonb, score numeric, interpretation text,
  created_at timestamptz not null default now(), completed_at timestamptz
);

do $$ declare t text; begin
  foreach t in array array['vault','patient_records','session_docs','patient_documents','test_definitions','test_assignments'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy "own rows" on %I for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
  end loop;
end $$;
revoke all on all tables in schema public from anon;

-- Arquivos: bucket privado, pasta = id do usuário (arquivos também criptografados no cliente)
insert into storage.buckets (id, name, public) values ('documents','documents', false) on conflict do nothing;
create policy "own files" on storage.objects for all to authenticated
  using (bucket_id='documents' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id='documents' and (storage.foldername(name))[1] = auth.uid()::text);

-- Link público do paciente: só via RPC com token (válido 30 dias, uso único). Correção feita no servidor.
create or replace function get_test(p_token uuid) returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object('name', d.name, 'description', d.description, 'questions', d.questions, 'options', d.options)
  from test_assignments a join test_definitions d on d.id = a.test_id
  where a.token = p_token and a.status = 'pending' and a.created_at > now() - interval '30 days';
$$;

create or replace function submit_test(p_token uuid, p_answers int[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a test_assignments; d test_definitions; total numeric := 0; i int; v numeric; mn numeric; mx numeric; lbl text;
begin
  select * into a from test_assignments
    where token = p_token and status = 'pending' and created_at > now() - interval '30 days' for update;
  if not found then raise exception 'invalid'; end if;
  select * into d from test_definitions where id = a.test_id;
  if coalesce(array_length(p_answers,1),0) <> jsonb_array_length(d.questions) then raise exception 'invalid'; end if;
  select min((o->>'value')::numeric), max((o->>'value')::numeric) into mn, mx from jsonb_array_elements(d.options) o;
  for i in 1..array_length(p_answers,1) loop
    v := p_answers[i];
    if not exists (select 1 from jsonb_array_elements(d.options) o where (o->>'value')::numeric = v) then raise exception 'invalid'; end if;
    if coalesce(d.scoring->'reverse','[]'::jsonb) @> to_jsonb(i-1) then v := mx + mn - v; end if;
    total := total + v;
  end loop;
  select r->>'label' into lbl from jsonb_array_elements(coalesce(d.scoring->'ranges','[]'::jsonb)) r
    where total between (r->>'min')::numeric and (r->>'max')::numeric limit 1;
  update test_assignments set answers = to_jsonb(p_answers), score = total, interpretation = lbl,
    status = 'done', completed_at = now() where id = a.id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function get_test(uuid), submit_test(uuid,int[]) from public;
grant execute on function get_test(uuid), submit_test(uuid,int[]) to anon, authenticated;
