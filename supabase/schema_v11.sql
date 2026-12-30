-- Parte 11: plano de tratamento, criptografado como a anamnese.
alter table patient_records drop constraint patient_records_kind_check;
alter table patient_records add constraint patient_records_kind_check check (kind in ('anamnese','formulacao','contrato','plano'));
