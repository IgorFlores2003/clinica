-- Parte 8: detalhes dos itens da agenda, iguais aos do Google Agenda (vão para lá, por isso não são criptografados: nada clínico aqui).
alter table appointments
  add column location text check (length(location) <= 300),
  add column description text check (length(description) <= 4000),
  add column reminder_min int check (reminder_min between -1 and 40320), -- null = padrão do Google, -1 = sem lembrete
  add column meet_url text check (meet_url ~ '^(https://meet\.google\.com/|pending-)'); -- pending-… = link pedido ao Google
