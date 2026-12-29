-- Parte 10: participantes convidados pelo Google Agenda (e-mails).
alter table appointments add column attendees text[] not null default '{}' check (cardinality(attendees) <= 20);
