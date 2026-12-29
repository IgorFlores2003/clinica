const fs = require('fs'), path = require('path')
exports.up = knex => knex.raw(fs.readFileSync(path.join(__dirname, '../../supabase/schema_v8.sql'), 'utf8'))
exports.down = async knex => {
  const { rows } = await knex.raw('select count(*) as total from appointments where coalesce(location, description, reminder_min::text, meet_url) is not null')
  if (Number(rows[0].total)) throw new Error('Há itens da agenda com local, descrição, lembrete ou videochamada. Limpe-os antes de reverter.')
  await knex.raw('alter table appointments drop column location, drop column description, drop column reminder_min, drop column meet_url')
}
