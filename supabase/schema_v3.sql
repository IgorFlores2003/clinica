-- Parte 3: MFA obrigatório, prontuário inalterável, auditoria, subescalas, ajustes de despesas.

-- 1) MFA: se a usuária tem autenticador verificado, o banco exige sessão aal2 em TODAS as tabelas.
create or replace function public.mfa_ok() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
$$;
revoke all on function public.mfa_ok() from public;
grant execute on function public.mfa_ok() to authenticated;

do $$ declare t text; begin
  foreach t in array array['patients','appointment_series','appointments','expenses','vault','patient_records',
                           'session_docs','patient_documents','test_definitions','test_assignments'] loop
    execute format('create policy "mfa required" on %I as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok())', t);
  end loop;
end $$;
create policy "mfa required" on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'documents' or public.mfa_ok()) with check (bucket_id <> 'documents' or public.mfa_ok());

-- 2) Prontuário: nunca pode ser excluído; editável só nas primeiras 24h; depois, apenas adendos.
alter table session_docs add column if not exists amends uuid references session_docs on delete restrict;
create or replace function lock_prontuario() returns trigger language plpgsql as $$
begin
  if old.kind = 'prontuario' then
    if tg_op = 'DELETE' then
      raise exception 'Registros de prontuário não podem ser excluídos (guarda mínima de 5 anos — Res. CFP 01/2009).';
    end if;
    if old.created_at < now() - interval '24 hours' then
      raise exception 'Registro de prontuário bloqueado após 24h. Crie um adendo.';
    end if;
    if new.kind <> old.kind or new.patient_id <> old.patient_id then raise exception 'Alteração não permitida.'; end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger session_docs_lock before update or delete on session_docs
  for each row execute function lock_prontuario();

-- 3) Auditoria (somente leitura e inserção; ninguém edita ou apaga pelo app)
create table audit_log (
  id bigserial primary key,
  owner_id uuid not null default auth.uid() references auth.users on delete restrict,
  at timestamptz not null default now(),
  action text not null, table_name text, record_id uuid, detail text
);
create index on audit_log (owner_id, at desc);
alter table audit_log enable row level security;
create policy "read own" on audit_log for select to authenticated using (owner_id = auth.uid());
create policy "insert own" on audit_log for insert to authenticated with check (owner_id = auth.uid());
create policy "mfa required" on audit_log as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok());

create or replace function audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record := coalesce(new, old);
begin
  insert into audit_log (owner_id, action, table_name, record_id)
  values (coalesce(auth.uid(), r.owner_id), tg_op, tg_table_name, r.id);
  return r;
end $$;
do $$ declare t text; begin
  foreach t in array array['patients','appointments','expenses','patient_records','session_docs',
                           'patient_documents','test_definitions','test_assignments'] loop
    execute format('create trigger audit after insert or update or delete on %I for each row execute function audit_trigger()', t);
  end loop;
end $$;

-- 4) Despesas: apagar o modelo recorrente não apaga o histórico já gerado
alter table expenses drop constraint if exists expenses_parent_id_fkey;
alter table expenses add constraint expenses_parent_id_fkey foreign key (parent_id) references expenses on delete set null;

-- 5) Testes: subescalas  (scoring.subscales = [{"name":"Somático","items":[0,3,5]}])
alter table test_assignments add column if not exists subscores jsonb;
create or replace function submit_test(p_token uuid, p_answers int[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a test_assignments; d test_definitions; total numeric := 0; i int; v numeric; mn numeric; mx numeric; lbl text;
        scored numeric[] := '{}'; subs jsonb := '{}'; s jsonb;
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
    scored := scored || v; total := total + v;
  end loop;
  for s in select * from jsonb_array_elements(coalesce(d.scoring->'subscales','[]'::jsonb)) loop
    subs := subs || jsonb_build_object(s->>'name',
      (select coalesce(sum(scored[x::int + 1]), 0) from jsonb_array_elements_text(s->'items') x));
  end loop;
  select r->>'label' into lbl from jsonb_array_elements(coalesce(d.scoring->'ranges','[]'::jsonb)) r
    where total between (r->>'min')::numeric and (r->>'max')::numeric limit 1;
  update test_assignments set answers = to_jsonb(p_answers), score = total, subscores = nullif(subs, '{}'::jsonb),
    interpretation = lbl, status = 'done', completed_at = now() where id = a.id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function submit_test(uuid,int[]) from public;
grant execute on function submit_test(uuid,int[]) to anon, authenticated;
revoke all on all tables in schema public from anon;
