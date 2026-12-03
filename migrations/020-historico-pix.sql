BEGIN;
ALTER TABLE r4_pix_pacotes ADD COLUMN br_code text;
ALTER TABLE r4_pix_pendencias ADD COLUMN br_code text;
CREATE INDEX ON r4_pix_pendencias (responsavel_id, criado_em DESC);
COMMIT;
