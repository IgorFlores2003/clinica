const fs = require('fs'), path = require('path')
exports.up = knex => knex.raw(fs.readFileSync(path.join(__dirname, '../../supabase/schema_v10.sql'), 'utf8'))
exports.down = async knex => {
  const { rows } = await knex.raw('select count(*) as total from appointments where cardinality(attendees) > 0')
  if (Number(rows[0].total)) throw new Error('Há sessões com participantes. Remova-os antes de reverter.')
  await knex.raw('alter table appointments drop column attendees')
}
