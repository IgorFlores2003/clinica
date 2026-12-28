const fs = require('fs'), path = require('path')
exports.up = knex => knex.raw(fs.readFileSync(path.join(__dirname, '../../supabase/schema_v2.sql'), 'utf8'))
exports.down = knex => knex.raw(`
  drop function if exists get_test(uuid), submit_test(uuid,int[]);
  drop table if exists test_assignments, test_definitions, patient_documents, session_docs, patient_records, vault cascade;
  alter table expenses drop column if exists parent_id;`)
