const fs = require('fs'), path = require('path')
exports.up = knex => knex.raw(fs.readFileSync(path.join(__dirname, '../../supabase/schema_v4.sql'), 'utf8'))
exports.down = async knex => {
  const { rows } = await knex.raw(`select
    (select count(*) from appointments where patient_id is null) + (select count(*) from appointment_series where patient_id is null or frequency = 'custom')
    + (select count(*) from psychologist_profile) as total`)
  if (Number(rows[0].total)) throw new Error('Há perfil, compromissos ou repetições personalizadas salvos. Remova-os antes de reverter.')
  await knex.raw(`
    drop trigger if exists appt_block_future on appointments;
    drop function if exists block_future_done();
    alter table appointments drop constraint appointments_patient_or_title, drop constraint appointments_commitment_status, drop column title, drop column color;
    alter table appointments alter column patient_id set not null;
    alter table appointment_series drop constraint series_patient_or_title, drop constraint series_custom_rule, drop constraint appointment_series_frequency_check,
      drop column title, drop column color, drop column rule;
    alter table appointment_series alter column patient_id set not null;
    alter table appointment_series add constraint appointment_series_frequency_check check (frequency in ('none','weekly','biweekly','monthly'));
    drop table psychologist_profile;`)
}
