const fs = require('fs'), path = require('path')
exports.up = knex => knex.raw(fs.readFileSync(path.join(__dirname, '../../supabase/schema_v9.sql'), 'utf8'))
exports.down = knex => knex.raw(`
  create function block_future_done() returns trigger language plpgsql as $$
  begin
    if new.status = 'confirmed' and new.start_at > now() then
      raise exception 'Esta sessão ainda não aconteceu, então não pode ficar como realizada.';
    end if;
    return new;
  end $$;
  create trigger appt_block_future before insert or update of status, start_at on appointments
    for each row execute function block_future_done();`)
