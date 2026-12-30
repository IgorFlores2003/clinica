-- Parte 12: rascunho, número da sessão e tipo de registro no prontuário.
alter table session_docs drop constraint session_docs_kind_check;
alter table session_docs add constraint session_docs_kind_check check (kind in ('note','prontuario','rascunho'));
alter table session_docs add column event text not null default 'sessao' check (event in ('sessao','contato','ausencia','outro'));
alter table session_docs add column session_number int check (session_number between 1 and 9999);
alter table session_docs add constraint session_docs_number_check check (session_number is null or (event = 'sessao' and amends is null));
create unique index session_docs_number_key on session_docs (patient_id, session_number) where kind = 'prontuario';

-- As 24h contam do momento em que o registro vira oficial, sempre pelo relógio do servidor.
create or replace function lock_prontuario() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.kind = 'prontuario' then new.created_at := now(); end if;
    return new;
  end if;
  if old.kind = 'prontuario' then
    if tg_op = 'DELETE' then
      raise exception 'Registros de prontuário não podem ser excluídos (guarda mínima de 5 anos — Res. CFP 01/2009).';
    end if;
    if old.created_at < now() - interval '24 hours' then
      raise exception 'Registro de prontuário bloqueado após 24h. Crie um adendo.';
    end if;
    if new.kind <> old.kind or new.amends is distinct from old.amends then raise exception 'Alteração não permitida.'; end if;
    new.created_at := old.created_at;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.patient_id <> old.patient_id then raise exception 'Alteração não permitida.'; end if;
  if new.kind <> old.kind then
    if old.kind <> 'rascunho' or new.kind <> 'prontuario' then raise exception 'Alteração não permitida.'; end if;
    new.created_at := now();
  end if;
  return new;
end $$;
drop trigger session_docs_lock on session_docs;
create trigger session_docs_lock before insert or update or delete on session_docs
  for each row execute function lock_prontuario();
