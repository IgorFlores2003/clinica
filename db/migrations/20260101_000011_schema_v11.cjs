const fs = require('fs'), path = require('path')
exports.up = knex => knex.raw(fs.readFileSync(path.join(__dirname, '../../supabase/schema_v11.sql'), 'utf8'))
exports.down = async knex => {
  const { rows } = await knex.raw("select count(*) as total from patient_records where kind = 'plano'")
  if (Number(rows[0].total)) throw new Error('Há planos de tratamento salvos. Reverter apagaria esses planos.')
  await knex.raw(`alter table patient_records drop constraint patient_records_kind_check;
    alter table patient_records add constraint patient_records_kind_check check (kind in ('anamnese','formulacao','contrato'))`)
}
