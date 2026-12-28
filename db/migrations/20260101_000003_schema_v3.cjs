const fs = require('fs'), path = require('path')
exports.up = knex => knex.raw(fs.readFileSync(path.join(__dirname, '../../supabase/schema_v3.sql'), 'utf8'))
exports.down = knex => knex.raw(`
  do $$ declare t text; begin
    foreach t in array array['patients','appointment_series','appointments','expenses','vault','patient_records','session_docs','patient_documents','test_definitions','test_assignments'] loop
      execute format('drop policy if exists "mfa required" on %I', t);
    end loop;
    foreach t in array array['patients','appointments','expenses','patient_records','session_docs','patient_documents','test_definitions','test_assignments'] loop
      execute format('drop trigger if exists audit on %I', t);
    end loop;
  end $$;
  drop policy if exists "mfa required" on storage.objects;
  drop trigger if exists session_docs_lock on session_docs;
  drop function if exists lock_prontuario(), audit_trigger();
  drop table if exists audit_log;
  drop function if exists public.mfa_ok();
  alter table session_docs drop column if exists amends;
  alter table test_assignments drop column if exists subscores;`)
