const fs = require('fs'), path = require('path')
const sql = f => fs.readFileSync(path.join(__dirname, '../../supabase', f), 'utf8')
exports.up = knex => knex.raw(sql('schema.sql'))
exports.down = knex => knex.raw('drop table if exists appointments, appointment_series, expenses, patients cascade')
