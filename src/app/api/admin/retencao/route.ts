import { lerSessaoAdmin } from '@/lib/admin-auth';
import { filtrarMateriasVisiveis } from '@/lib/cliente-helpers';
import { sql } from '@/lib/db';
import { lerOperacaoR4 } from '@/lib/operacao-r4-db';
import { podeOperacao } from '@/lib/operacao-r4';

const json = (dados: object, status = 200) => Response.json(dados, { status, headers: { 'Cache-Control': 'private, no-store' } });
const dataValida = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;

export async function GET(req: Request) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return json({ erro: 'Entre no painel para continuar.' }, 401);
    try {
        if (sessao.role === 'professor' || !podeOperacao(await lerOperacaoR4(), sessao.role, 'todosAlunos')) {
            return json({ erro: 'Seu perfil precisa da permissão de visualizar todos os alunos.' }, 403);
        }
        const params = new URL(req.url).searchParams;
        const de = params.get('de') ?? '';
        const ate = params.get('ate') ?? '';
        if (!dataValida(de) || !dataValida(ate) || de > ate) return json({ erro: 'Selecione um período válido.' }, 400);
        const unidade = params.get('unidade') ?? '';
        const materia = params.get('materia') ?? '';
        const filtrado = Boolean(unidade || materia);
        const [alunos, meses, [inativacoes], catalogo] = await sql.transaction([
            sql`WITH base AS (
                SELECT ag.aluno_id, ag.data, ag.status, ag.materia, p.nome AS professor,
                    ag.data BETWEEN ${de}::date AND ${ate}::date AS periodo
                FROM agendamentos ag LEFT JOIN professores p ON p.id = ag.professor_id LEFT JOIN unidades u ON u.id = ag.unidade_id
                WHERE ag.aluno_id IS NOT NULL AND ag.excluido_em IS NULL
                  AND (${unidade} = '' OR u.nome = ${unidade} OR (${unidade} = 'Online' AND u.nome ILIKE 'Online%'))
                  AND (${materia} = '' OR trim(ag.materia) = ${materia})
            ), resumo AS (
                SELECT aluno_id,
                    min(data) FILTER (WHERE status = 'realizado')::text AS primeira,
                    max(data) FILTER (WHERE status = 'realizado')::text AS ultima,
                    bool_or(periodo AND status IN ('agendado','confirmado','realizado')) AS em_aula,
                    bool_or(data >= (now() AT TIME ZONE 'America/Bahia')::date AND status IN ('agendado','confirmado')) AS retorno,
                    count(*) FILTER (WHERE periodo AND status IN ('realizado','falta','desmarcado_com_cobranca','desmarcado_sem_cobranca'))::int AS marcadas,
                    count(*) FILTER (WHERE periodo AND status = 'realizado')::int AS realizadas,
                    count(*) FILTER (WHERE periodo AND status = 'falta')::int AS faltas,
                    count(*) FILTER (WHERE periodo AND status = 'desmarcado_com_cobranca')::int AS perdidas,
                    array_agg(DISTINCT professor ORDER BY professor) FILTER (WHERE status = 'realizado' AND professor IS NOT NULL) AS professores,
                    array_agg(DISTINCT materia ORDER BY materia) FILTER (WHERE status = 'realizado' AND nullif(materia,'') IS NOT NULL) AS materias
                FROM base GROUP BY aluno_id
            )
            SELECT a.id, a.nome_aluno AS nome, a.serie, a.colegio_nome AS escola, coalesce(a.ativo,true) AS ativo,
                coalesce(r.nome,a.responsavel_nome) AS responsavel,
                coalesce(nullif(r.telefone,''),nullif(a.telefone,''),a.contato_importado) AS telefone,
                resumo.primeira, resumo.ultima, resumo.em_aula, resumo.retorno,
                coalesce(resumo.marcadas,0) AS marcadas, coalesce(resumo.realizadas,0) AS realizadas,
                coalesce(resumo.faltas,0) AS faltas, coalesce(resumo.perdidas,0) AS perdidas,
                coalesce(resumo.professores,ARRAY[]::text[]) AS professores, coalesce(resumo.materias,ARRAY[]::text[]) AS materias
            FROM alunos a LEFT JOIN responsaveis r ON r.id=a.responsavel_id
            LEFT JOIN resumo ON resumo.aluno_id=a.id WHERE NOT ${filtrado} OR resumo.aluno_id IS NOT NULL ORDER BY a.nome_aluno,a.id`,
            sql`WITH meses AS (
                SELECT generate_series(date_trunc('month',now() AT TIME ZONE 'America/Bahia')-interval '11 months',
                    date_trunc('month',now() AT TIME ZONE 'America/Bahia'), interval '1 month') AS mes
            ) SELECT to_char(m.mes,'YYYY-MM') AS mes,
                count(DISTINCT a.aluno_id)::int AS total,
                count(DISTINCT a.aluno_id) FILTER (WHERE a.data BETWEEN ${de}::date AND ${ate}::date)::int AS recorte
            FROM meses m LEFT JOIN agendamentos a ON a.data >= m.mes::date AND a.data < (m.mes+interval '1 month')::date
                AND a.excluido_em IS NULL AND a.status IN ('agendado','confirmado','realizado','desmarcado_com_cobranca')
                AND (${materia} = '' OR trim(a.materia) = ${materia})
                AND (${unidade} = '' OR EXISTS (SELECT 1 FROM unidades u WHERE u.id=a.unidade_id
                    AND (u.nome=${unidade} OR (${unidade}='Online' AND u.nome ILIKE 'Online%'))))
            GROUP BY m.mes ORDER BY m.mes`,
            sql`SELECT count(DISTINCT aluno_id)::int AS total FROM r4_alunos_inativacoes i
                WHERE (ocorrido_em AT TIME ZONE 'America/Bahia')::date BETWEEN ${de}::date AND ${ate}::date
                AND (NOT ${filtrado} OR EXISTS (
                    SELECT 1 FROM agendamentos ag LEFT JOIN unidades u ON u.id=ag.unidade_id
                    WHERE ag.aluno_id=i.aluno_id AND ag.excluido_em IS NULL
                    AND (${materia}='' OR trim(ag.materia)=${materia})
                    AND (${unidade}='' OR u.nome=${unidade} OR (${unidade}='Online' AND u.nome ILIKE 'Online%'))
                ))`,
            sql`SELECT DISTINCT trim(nome) AS nome FROM (
                SELECT unnest(materias) AS nome FROM professores
                UNION SELECT materia FROM agendamentos WHERE excluido_em IS NULL
            ) opcoes WHERE nullif(trim(nome),'') IS NOT NULL ORDER BY 1`,
        ]);
        return json({ alunos, meses, inativados: inativacoes.total, materias: filtrarMateriasVisiveis(catalogo.map(item => item.nome)) });
    } catch {
        return json({ erro: 'Não foi possível carregar o painel de retenção.' }, 503);
    }
}


