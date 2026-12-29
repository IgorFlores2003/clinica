const fs = require('fs'), path = require('path')
exports.up = knex => knex.raw(fs.readFileSync(path.join(__dirname, '../../supabase/schema_v7.sql'), 'utf8'))
exports.down = knex => knex.raw('drop table google_sync')
