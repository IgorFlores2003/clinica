-- Parte 9: a psicóloga pode marcar "Realizada" a qualquer momento, inclusive antes do horário.
drop trigger appt_block_future on appointments;
drop function block_future_done();
