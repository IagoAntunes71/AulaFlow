import { sql } from '@/lib/db';

export function consultarDistribuicaoUnidades(datas: string[]) {
    return sql`
        SELECT d.professor_id, to_char(d.data, 'YYYY-MM-DD') AS data, coalesce(u.unidade_presencial_id, d.unidade_id) AS unidade_id
        FROM r4_distribuicao_unidades d
        JOIN unidades u ON u.id = d.unidade_id AND u.ativa
        WHERE d.data = ANY(${datas}::date[])
    `;
}
