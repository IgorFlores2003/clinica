const fs = require('fs'), path = require('path')
const read = name => fs.readFileSync(path.join(__dirname, '../../supabase', name), 'utf8')
exports.up = knex => knex.raw(read('schema_v12.sql'))
exports.down = async knex => {
  const { rows } = await knex.raw("select count(*) as total from session_docs where kind = 'rascunho' or session_number is not null or event <> 'sessao'")
  if (Number(rows[0].total)) throw new Error('Há rascunhos ou registros numerados no prontuário. Reverter perderia essas informações.')
  const previousLock = read('schema_v3.sql').match(/create or replace function lock_prontuario[\s\S]*?for each row execute function lock_prontuario\(\);/)[0]
  await knex.raw(`drop trigger session_docs_lock on session_docs;
    drop index session_docs_number_key;
    alter table session_docs drop constraint session_docs_number_check, drop column session_number, drop column event;
    alter table session_docs drop constraint session_docs_kind_check;
    alter table session_docs add constraint session_docs_kind_check check (kind in ('note','prontuario'));
    ${previousLock}`)
}
