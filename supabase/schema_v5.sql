-- Parte 5: contrato como arquivo enviado e exclusão de paciente.

alter table patient_documents add column kind text not null default 'document' check (kind in ('document','contract'));

-- Exclui tudo do paciente numa transação só e devolve os caminhos dos arquivos, que o app remove do Storage em seguida.
-- Roda com as permissões de quem chama: RLS, MFA e auditoria continuam valendo.
create function delete_patient(p_patient uuid) returns text[]
language plpgsql security invoker set search_path = public as $$
declare paths text[];
begin
  perform 1 from patients where id = p_patient for update;
  if not found then raise exception 'Paciente não encontrado.'; end if;
  if exists (select 1 from session_docs where patient_id = p_patient and kind = 'prontuario') then
    raise exception 'Este paciente tem prontuário, que precisa ser guardado por no mínimo 5 anos (Res. CFP 01/2009). Arquive o paciente em vez de excluir.';
  end if;
  select coalesce(array_agg(path), '{}') into paths from patient_documents where patient_id = p_patient;
  delete from patient_documents where patient_id = p_patient;
  delete from patient_records where patient_id = p_patient;
  delete from session_docs where patient_id = p_patient;
  delete from test_assignments where patient_id = p_patient;
  delete from appointments where patient_id = p_patient;
  delete from appointment_series where patient_id = p_patient;
  delete from patients where id = p_patient;
  return paths;
end $$;
revoke all on function delete_patient(uuid) from public, anon;
grant execute on function delete_patient(uuid) to authenticated;
