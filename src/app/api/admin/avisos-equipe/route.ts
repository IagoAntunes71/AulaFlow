import { lerSessaoAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';
import { obterAgoraBahia } from '@/lib/horarios-reforco';
import { enderecoMapa } from '@/lib/admin-navegacao';

const horarios = [690, 750, 810];
let preparo: Promise<unknown> | undefined;

function prepararAvisos() {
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
    ]).catch(erro => { preparo = undefined; throw erro; });
    return preparo;
}

function resposta(dados: object, status = 200) {
    return Response.json(dados, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

async function consultarBloqueios(contaId: number, dia: string) {
    return sql`
        WITH bloqueios AS (
            SELECT b.*, p.nome, nullif(p.grupo_professor, '') AS grupo,
                coalesce(b.ocorrencia_id::text, b.id::text) AS chave
            FROM r4_bloqueios_agenda b JOIN professores p ON p.id = b.professor_id
            WHERE b.data = ${dia}::date AND coalesce(b.origem, 'manual') = 'manual'
        ), ocorrencias AS (
            SELECT DISTINCT ON (chave) * FROM bloqueios ORDER BY chave, atualizado_em DESC, id
        )
        SELECT 'bloqueio:' || b.chave AS id, 'Agenda' AS categoria,
            CASE WHEN conflito.total > 0 THEN 'Bloqueio com aulas marcadas' ELSE 'Novo bloqueio na agenda' END AS titulo,
            concat_ws(' · ', b.nome, left(b.hora_inicio::text, 5) || '–' || left(b.hora_fim::text, 5),
                CASE WHEN conflito.total = 1 THEN '1 aula coincide com o bloqueio. Confira o mapa.'
                    WHEN conflito.total > 1 THEN conflito.total || ' aulas coincidem com o bloqueio. Confira o mapa.'
                    ELSE b.motivo END) AS mensagem,
            b.atualizado_em AS criado_em, conflito.total > 0 AS urgente, 'mapa' AS destino,
            to_char(b.data, 'YYYY-MM-DD') AS dia, NULL::int AS unidade_id,
            l.lido_em IS NOT NULL AS lido, b.atualizado_em >= now() - interval '18 hours' AS modal
        FROM ocorrencias b
        CROSS JOIN LATERAL (
            SELECT count(*)::int AS total
            FROM agendamentos a JOIN professores p ON p.id = a.professor_id
            CROSS JOIN LATERAL (
                SELECT a.data + coalesce(a.hora_inicio::time, a.horario::time) AS inicio,
                    a.data + a.hora_fim::time + CASE WHEN a.hora_fim::time < coalesce(a.hora_inicio::time, a.horario::time)
                        THEN interval '1 day' ELSE interval '0' END AS fim
            ) horario
            WHERE a.data BETWEEN b.data - 1 AND b.data + 1
                AND a.excluido_em IS NULL AND coalesce(a.status, 'confirmado') IN ('agendado', 'confirmado', 'reservado')
                AND (nullif(p.grupo_professor, '') = b.grupo OR EXISTS (
                    SELECT 1 FROM bloqueios membro
                    WHERE membro.chave = b.chave AND membro.professor_id = a.professor_id
                ))
                AND horario.inicio < b.data + b.hora_fim
                AND coalesce(horario.fim, horario.inicio + coalesce(a.duracao_minutos, 100) * interval '1 minute')
                    > b.data + b.hora_inicio
        ) conflito
        LEFT JOIN r4_avisos_equipe_leituras l
            ON l.aviso_id = 'bloqueio:' || b.chave AND l.conta_id = ${contaId}
        ORDER BY (l.lido_em IS NULL) DESC, urgente DESC, criado_em DESC LIMIT 100
    `;
}

export async function GET() {
    const sessao = await lerSessaoAdmin();
    if (!sessao || sessao.role === 'professor') return resposta({ error: 'Acesso restrito.' }, 403);
    const agora = obterAgoraBahia();
    const horario = horarios.filter(minuto => minuto <= agora.minutosDoDia).at(-1);
    try {
        await prepararAvisos();
        let erroHorario = false;
        if (horario !== undefined) {
            await sql`INSERT INTO r4_avisos_equipe_horarios (dia, minuto, pendentes)
                SELECT ${agora.dataISO}::date, ${horario}::int,
                    (SELECT count(*)::int FROM agendamentos
                        WHERE data = ${agora.dataISO}::date AND status = 'agendado' AND excluido_em IS NULL)
                WHERE NOT EXISTS (SELECT 1 FROM r4_avisos_equipe_horarios
                    WHERE dia = ${agora.dataISO}::date AND minuto = ${horario}::int)
                ON CONFLICT DO NOTHING`.catch(erro => {
                erroHorario = true;
                console.error('Falha ao registrar horário dos avisos da equipe', (erro as { code?: string }).code);
            });
        }

        const gerais = sql`
            WITH eventos AS (
                SELECT 'confirmacao:' || dia || ':' || minuto AS id, 'Agenda' AS categoria,
                    'Confirmação das ' || to_char(make_time(minuto / 60, minuto % 60, 0), 'HH24:MI') AS titulo,
                    CASE WHEN pendentes = 0 THEN 'Todas as aulas estão confirmadas. Nenhuma aula segue como agendada no mapa.'
                         WHEN pendentes = 1 THEN '1 aula ainda aguarda confirmação. Confirme até 14:00.'
                         ELSE pendentes || ' aulas ainda aguardam confirmação. Confirme até 14:00.' END AS mensagem,
                    capturado_em AS criado_em,
                    dia, NULL::int AS unidade_id, pendentes > 0 AS urgente, true AS modal, 'mapa' AS destino
                FROM r4_avisos_equipe_horarios WHERE dia = ${agora.dataISO}::date
                UNION ALL
                SELECT 'agenda:' || h.id, 'Agenda',
                    CASE WHEN h.acao = 'cancelamento' THEN
                        CASE h.atual->>'status' WHEN 'desmarcado_com_cobranca' THEN 'Cliente desmarcou com cobrança'
                        ELSE 'Cliente desmarcou sem cobrança' END
                        WHEN h.acao = 'remanejamento' THEN 'Aula de hoje remanejada'
                        ELSE 'Agendamento pelo Portal do Aluno' END,
                    concat_ws(' · ', coalesce(nullif(a.aluno_nome,''), a.nome_aluno, 'Aluno'),
                        to_char(a.data, 'DD/MM'), to_char(coalesce(a.hora_inicio,a.horario), 'HH24:MI'), u.nome),
                    h.ocorrido_em, a.data, a.unidade_id, a.data = ${agora.dataISO}::date,
                    true, 'mapa'
                FROM r4_auditoria h JOIN agendamentos a ON a.id =
                    CASE WHEN h.entidade = 'agendamentos' AND h.registro_id ~ '^[0-9]{1,18}$'
                        THEN h.registro_id::bigint END
                LEFT JOIN unidades u ON u.id = a.unidade_id
                WHERE h.entidade = 'agendamentos' AND h.ocorrido_em >= now() - interval '7 days'
                    AND ((h.acao = 'cancelamento' AND h.atual->>'status' IN ('desmarcado_sem_cobranca','desmarcado_com_cobranca')
                            AND (ends_with(h.ator, 'Portal do Aluno') OR ends_with(h.ator, 'Botão do WhatsApp')))
                        OR (h.acao = 'insert' AND ends_with(h.ator, 'Portal do Aluno'))
                        OR (h.acao = 'remanejamento' AND a.data = ${agora.dataISO}::date))
                UNION ALL
                SELECT 'whatsapp:' || l.id, 'WhatsApp', 'Falha no lembrete de WhatsApp',
                    concat_ws(' · ', coalesce(nullif(a.aluno_nome,''), a.nome_aluno, 'Aluno'),
                        to_char(a.data,'DD/MM'), to_char(coalesce(a.hora_inicio,a.horario),'HH24:MI')),
                    l.atualizado_em, a.data, a.unidade_id, a.data = ${agora.dataISO}::date, true, 'mapa'
                FROM r4_lembretes_whatsapp l JOIN agendamentos a ON a.id = l.agendamento_id
                WHERE l.estado = 'erro' AND l.atualizado_em >= now() - interval '7 days'
                    AND a.excluido_em IS NULL AND a.status IN ('agendado','confirmado')
                    AND l.versao = a.versao_whatsapp
                UNION ALL
                SELECT 'whatsapp-historico:' || h.id, 'WhatsApp', 'Falha ao solicitar confirmação',
                    concat_ws(' · ', coalesce(nullif(a.aluno_nome,''), a.nome_aluno, 'Aluno'),
                        to_char(a.data,'DD/MM'), to_char(coalesce(a.hora_inicio,a.horario),'HH24:MI')),
                    h.criado_em, a.data, a.unidade_id, a.data = ${agora.dataISO}::date, true, 'mapa'
                FROM r4_agendamento_historico h JOIN agendamentos a ON a.id = h.agendamento_id
                WHERE (h.acao LIKE 'Falha no envio do pedido%' OR h.acao = 'Falha no envio da confirmação pelo Portal')
                    AND h.criado_em >= now() - interval '7 days'
                    AND a.excluido_em IS NULL AND a.status IN ('agendado','confirmado')
                UNION ALL
                SELECT 'credito:' || v.id, 'Financeiro', 'Aviso financeiro',
                    concat_ws(' · ', a.nome_aluno, v.mensagem), v.criado_em, NULL::date, NULL::int, false, true, 'financeiro'
                FROM r4_creditos_avisos v JOIN alunos a ON a.id = v.aluno_id
                WHERE v.criado_em >= now() - interval '7 days'
                UNION ALL
                SELECT 'pix:' || p.txid || CASE WHEN p.pago_em IS NULL THEN ':pendente' ELSE ':confirmado' END,
                    'Financeiro', CASE WHEN p.pago_em IS NULL THEN 'Pix aguardando conferência' ELSE 'Recebimento Pix confirmado' END,
                    r.nome, coalesce(p.pago_em, p.criado_em), NULL::date, NULL::int, false, true, 'financeiro'
                FROM (
                    SELECT txid, responsavel_id, pago_em, criado_em FROM r4_pix_pacotes
                    UNION ALL SELECT txid, responsavel_id, pago_em, criado_em FROM r4_pix_pendencias
                ) p JOIN responsaveis r ON r.id = p.responsavel_id
                WHERE coalesce(p.pago_em,p.criado_em) >= now() - interval '7 days'
            ), unicos AS (
                SELECT DISTINCT ON (id) * FROM eventos ORDER BY id, urgente DESC, criado_em DESC
            )
            SELECT e.id, e.categoria, e.titulo, e.mensagem, e.criado_em, e.urgente, e.destino,
                to_char(e.dia,'YYYY-MM-DD') AS dia, e.unidade_id, l.lido_em IS NOT NULL AS lido,
                e.modal AND e.criado_em >= now() - interval '18 hours' AS modal
            FROM unicos e LEFT JOIN r4_avisos_equipe_leituras l ON l.aviso_id = e.id AND l.conta_id = ${sessao.id}
            ORDER BY (e.modal AND l.lido_em IS NULL AND e.criado_em >= now() - interval '18 hours') DESC,
                (e.urgente AND l.lido_em IS NULL) DESC, e.criado_em DESC, e.id LIMIT 100`;
        const resultados = await Promise.allSettled([consultarBloqueios(sessao.id, agora.dataISO), gerais]);
        const itens = resultados.flatMap((resultado, indice) => {
            if (resultado.status === 'fulfilled') return resultado.value;
            console.error('Falha ao consultar avisos da equipe', indice === 0 ? 'bloqueios' : 'gerais',
                (resultado.reason as { code?: string }).code);
            return [];
        });
        if (resultados.every(resultado => resultado.status === 'rejected')) {
            return resposta({ error: 'Falha ao consultar avisos.' }, 500);
        }
        itens.sort((a, b) => Number(b.modal && !b.lido) - Number(a.modal && !a.lido) ||
            Number(b.urgente && !b.lido) - Number(a.urgente && !a.lido) ||
            new Date(b.criado_em).getTime() - new Date(a.criado_em).getTime());
        return resposta({ parcial: erroHorario || resultados.some(resultado => resultado.status === 'rejected'), itens: itens.slice(0, 100).map(({ dia, unidade_id, destino, ...item }) => ({
            ...item,
            href: destino === 'mapa' ? enderecoMapa(dia, unidade_id ?? 'todas') : '/admin/pix-fechamento',
        })) });
    } catch (erro) {
        console.error('Falha ao consultar avisos da equipe', (erro as { code?: string }).code);
        return resposta({ error: 'Falha ao consultar avisos.' }, 500);
    }
}

export async function POST(req: Request) {
    const sessao = await lerSessaoAdmin();
    if (!sessao || sessao.role === 'professor') return resposta({ error: 'Acesso restrito.' }, 403);
    const dados = await req.json().catch(() => null);
    const id: unknown = dados?.id;
    if (typeof id !== 'string' || !/^[\w:-]{1,160}$/.test(id)) return resposta({ error: 'Aviso inválido.' }, 400);
    try {
        await prepararAvisos();
        await sql`INSERT INTO r4_avisos_equipe_leituras (conta_id, aviso_id)
            VALUES (${sessao.id}, ${id}) ON CONFLICT DO NOTHING`;
        return resposta({ sucesso: true });
    } catch {
        return resposta({ error: 'Não foi possível confirmar a leitura.' }, 500);
    }
}
