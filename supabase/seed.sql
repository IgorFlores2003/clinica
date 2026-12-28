-- Dados de DEMONSTRAÇÃO (fictícios). Rode no SQL Editor DEPOIS de schema.sql e schema_v2.sql
-- e depois de criar seu usuário. Troque o e-mail abaixo. Para apagar: rode o bloco "LIMPAR" no fim.
do $$
declare
  uid uuid := (select id from auth.users where email = 'SEU_EMAIL_AQUI');
  p1 uuid; p2 uuid; p3 uuid;
begin
  if uid is null then raise exception 'Usuário não encontrado: troque SEU_EMAIL_AQUI pelo e-mail do login'; end if;

  insert into patients (owner_id, full_name, birth_date, cpf, address, email, phone, emergency_name, emergency_relation, emergency_phone, session_price, cancel_price)
  values (uid,'[DEMO] Ana Souza','1990-04-12','000.000.000-01','Rua A, 100 - São Paulo/SP','ana@exemplo.com','(11) 90000-0001','Carlos Souza','Irmão','(11) 90000-1001',200,100) returning id into p1;
  insert into patients (owner_id, full_name, birth_date, cpf, address, email, phone, emergency_name, emergency_relation, emergency_phone, session_price, cancel_price)
  values (uid,'[DEMO] Bruno Lima','1985-09-30','000.000.000-02','Rua B, 200 - São Paulo/SP','bruno@exemplo.com','(11) 90000-0002','Marta Lima','Mãe','(11) 90000-1002',180,90) returning id into p2;
  insert into patients (owner_id, full_name, birth_date, cpf, address, email, phone, emergency_name, emergency_relation, emergency_phone, session_price, cancel_price)
  values (uid,'[DEMO] Carla Dias','2001-01-05','000.000.000-03','Rua C, 300 - São Paulo/SP','carla@exemplo.com','(11) 90000-0003','Paulo Dias','Pai','(11) 90000-1003',220,110) returning id into p3;

  -- Sessões semanais nas últimas 3 semanas (status variados) e nas próximas 3
  insert into appointments (owner_id, patient_id, start_at, end_at, status)
  select uid, p, d, d + interval '50 minutes',
         case when d < now() then (array['confirmed','confirmed','no_show','cancelled'])[1 + (extract(week from d)::int + h) % 4] else 'scheduled' end
  from (values (p1, 9), (p2, 11), (p3, 15)) as x(p, h),
       generate_series(date_trunc('day', now()) - interval '21 days', date_trunc('day', now()) + interval '21 days', interval '7 days') as g(day),
       lateral (select g.day + (x.h || ' hours')::interval as d) t;

  insert into expenses (owner_id, description, amount, due_date, recurring) values
    (uid,'[DEMO] Aluguel da sala', 1500, date_trunc('month', now())::date + 4, 'monthly'),
    (uid,'[DEMO] Internet', 120, date_trunc('month', now())::date + 9, 'monthly'),
    (uid,'[DEMO] Anuidade CRP', 600, date_trunc('month', now())::date + 14, 'yearly');
end $$;

-- LIMPAR (descomente para remover só os dados de demonstração):
-- delete from appointments where patient_id in (select id from patients where full_name like '[DEMO]%');
-- delete from patients where full_name like '[DEMO]%';
-- delete from expenses where description like '[DEMO]%';
