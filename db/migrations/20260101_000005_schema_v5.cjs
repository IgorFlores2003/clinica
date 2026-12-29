const fs = require('fs'), path = require('path')
exports.up = knex => knex.raw(fs.readFileSync(path.join(__dirname, '../../supabase/schema_v5.sql'), 'utf8'))
exports.down = async knex => {
  const { rows } = await knex.raw(`select count(*) as total from patient_documents where kind = 'contract'`)
  if (Number(rows[0].total)) throw new Error('Há contratos enviados. Remova-os antes de reverter.')
  await knex.raw('drop function delete_patient(uuid); alter table patient_documents drop column kind;')
}
