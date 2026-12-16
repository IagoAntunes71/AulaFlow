import { lerSessaoAdmin } from '@/lib/admin-auth';
import { LISTA_STATUS_AULA_R4, normalizarStatusAulaR4 } from '@/lib/agenda-status-r4';
import { materiaBase } from '@/lib/materia-aula';
import { sql } from '@/lib/db';

export async function GET(req: Request) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return Response.json({ error: 'Sessão expirada.' }, { status: 401 });
    if (sessao.role !== 'admin') return Response.json({ error: 'Acesso restrito.' }, { status: 403 });

    const params = new URL(req.url).searchParams;
    const mes = params.get('mes') ?? '';
    const historico = params.get('visao') === 'historico';
    if (!historico && !/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)) {
        return Response.json({ error: 'Mês inválido.' }, { status: 400 });
    }

    const agendamentos = sql`SELECT a.* FROM agendamentos a WHERE a.excluido_em IS NULL AND a.data IS NOT NULL`;
    const periodo = mes + '-01';
    const janela = sql`SELECT * FROM (${agendamentos}) a
        WHERE a.data >= ${periodo}::date AND a.data < ${periodo}::date + interval '1 month'`;
    try {
        if (historico) {
            const series = await sql`SELECT to_char(data, 'YYYY-MM') AS mes, status, count(*)::int AS total
                FROM (${agendamentos}) a GROUP BY 1, 2 ORDER BY 1`;
            const meses = new Map<string, { mes: string; total: number; realizadas: number; comCobranca: number; semCobranca: number }>();
            for (const item of series) {
                const linha = meses.get(item.mes) ?? { mes: item.mes, total: 0, realizadas: 0, comCobranca: 0, semCobranca: 0 };
                linha.total += item.total;
                const status = normalizarStatusAulaR4(item.status);
                if (status === 'realizado') linha.realizadas += item.total;
                if (status === 'desmarcado_com_cobranca') linha.comCobranca += item.total;
                if (status === 'desmarcado_sem_cobranca') linha.semCobranca += item.total;
                meses.set(item.mes, linha);
            }
            return Response.json({ historico: [...meses.values()] }, { headers: { 'Cache-Control': 'private, no-store' } });
        }

        const [statusBrutos, [indicadores], [unidades, professores]] = await Promise.all([
            sql`SELECT status, count(*)::int AS total,
                coalesce(sum(coalesce(
                    CASE WHEN hora_fim > coalesce(hora_inicio, horario)
                        THEN extract(epoch FROM (hora_fim - coalesce(hora_inicio, horario))) / 60 END,
                    nullif(duracao_minutos, 0), 100)), 0)::int AS minutos
                FROM (${janela}) a GROUP BY status`,
            sql`SELECT count(DISTINCT aluno_id)::int AS alunos, count(DISTINCT professor_id)::int AS professores,
                array_agg(DISTINCT materia) FILTER (WHERE materia IS NOT NULL) AS materias,
                count(DISTINCT coalesce(u.unidade_presencial_id, a.unidade_id))::int AS unidades
                FROM (${janela}) a LEFT JOIN unidades u ON u.id = a.unidade_id`,
            sql.transaction([
                sql`WITH realizadas AS (
                    SELECT coalesce(u.unidade_presencial_id, a.unidade_id) AS unidade_id, count(*)::int AS total
                    FROM (${janela}) a LEFT JOIN unidades u ON u.id = a.unidade_id
                    WHERE lower(btrim(a.status)) IN ('realizado', 'concluido') GROUP BY 1
                )
                SELECT coalesce(u.nome, 'Unidade não informada') AS nome, coalesce(r.total, 0)::int AS total
                FROM unidades u FULL JOIN realizadas r ON r.unidade_id = u.id
                WHERE r.total IS NOT NULL OR (u.ativa AND u.unidade_presencial_id IS NULL)
                ORDER BY 1`,
                sql`SELECT p.id, p.nome, count(*)::int AS total,
                    count(*) FILTER (WHERE lower(btrim(a.status)) IN ('realizado', 'concluido'))::int AS realizadas
                    FROM (${janela}) a JOIN professores p ON p.id = a.professor_id
                    GROUP BY p.id, p.nome ORDER BY total DESC, p.nome LIMIT 12`,
            ]),
        ]);

        const status = LISTA_STATUS_AULA_R4.map(({ valor, rotulo }) => ({ valor, rotulo, total: 0, minutos: 0 }));
        for (const item of statusBrutos) {
            const linha = status.find(meta => meta.valor === normalizarStatusAulaR4(item.status));
            if (linha) { linha.total += item.total; linha.minutos += item.minutos; }
        }
        const materiasBrutas: string[] | null = indicadores.materias;
        const materias = new Set((materiasBrutas ?? []).map(materiaBase).filter(Boolean));
        return Response.json({ status, indicadores: { ...indicadores, materias: materias.size }, unidades, professores }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch (error) {
        console.error('Falha ao consultar o Painel do Reforço', (error as { code?: string }).code);
        return Response.json({ error: 'Não foi possível carregar os indicadores.' }, { status: 503 });
    }
}
