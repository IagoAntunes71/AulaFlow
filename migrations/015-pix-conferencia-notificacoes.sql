BEGIN;
ALTER TABLE r4_pix_pacotes ADD COLUMN confirmado_por text, ADD COLUMN notificacao_lida_em timestamptz;
COMMIT;
