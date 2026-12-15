import { sql } from '@/lib/db';

export const horariosAvisosEquipe = [690, 750, 810];
let preparo: Promise<unknown> | undefined;

export function prepararAvisos() {
    preparo ??= sql.transaction([
        sql`SELECT pg_advisory_xact_lock(840487)`,
        sql`CREATE TABLE IF NOT EXISTS r4_avisos_equipe_leituras (
            conta_id integer NOT NULL, aviso_id text NOT NULL,
            lido_em timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (conta_id, aviso_id)
        )`,
        sql`CREATE TABLE IF NOT EXISTS r4_avisos_equipe_horarios (
            dia date NOT NULL, minuto integer NOT NULL, pendentes integer NOT NULL,
            capturado_em timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (dia, minuto)
        )`,
        sql`ALTER TABLE r4_avisos_equipe_leituras ENABLE ROW LEVEL SECURITY`,
        sql`ALTER TABLE r4_avisos_equipe_horarios ENABLE ROW LEVEL SECURITY`,
        sql`ALTER TABLE r4_avisos_equipe_horarios ADD COLUMN IF NOT EXISTS push_em timestamptz`,
    ]).catch(erro => { preparo = undefined; throw erro; });
    return preparo;
}

export function registrarHorarioAvisos(dia: string, minuto: number) {
    return sql`INSERT INTO r4_avisos_equipe_horarios (dia, minuto, pendentes)
                SELECT ${dia}::date, ${minuto}::int,
                    (SELECT count(*)::int FROM agendamentos
                        WHERE data = ${dia}::date AND status = 'agendado' AND excluido_em IS NULL)
                WHERE NOT EXISTS (SELECT 1 FROM r4_avisos_equipe_horarios
                    WHERE dia = ${dia}::date AND minuto = ${minuto}::int)
                ON CONFLICT DO NOTHING`;
}
