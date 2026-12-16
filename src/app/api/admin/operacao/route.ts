import { NextRequest, NextResponse } from 'next/server';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import { lerOperacaoR4, gravarOperacaoR4 } from '@/lib/operacao-r4-db';
import { podeOperacao, validarOperacao } from '@/lib/operacao-r4';
import { obterAgoraBahia } from '@/lib/horarios-reforco';
import { normalizarStatusAulaR4 } from '@/lib/agenda-status-r4';
import { garantirHistoricoAgendamento } from '@/lib/agendamento-historico';
import { sql } from '@/lib/db';

function erro(error: string, status: number) { return NextResponse.json({ error }, { status }); }
const mesValido = /^(20\d{2})-(0[1-9]|1[0-2])$/;

export async function GET(req: NextRequest) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return erro('Não autorizado.', 401);
    try {
        const cfg = await lerOperacaoR4();
        const painel = req.nextUrl.searchParams.get('painel');
        if (!painel) return NextResponse.json({ cfg });
        if (!['metas', 'alunos', 'recepcao'].includes(painel)) return erro('Consulta inválida.', 400);
        if (painel === 'metas' && sessao.role === 'atendimento') return erro('Não autorizado.', 403);
        if (painel === 'recepcao' && sessao.role === 'professor' && !cfg.exibirRepasses) return erro('Repasses ocultos.', 403);
        const hoje = obterAgoraBahia().dataISO;
        const mes = req.nextUrl.searchParams.get('mes') || hoje.slice(0, 7);
        if (!mesValido.test(mes)) return erro('Mês inválido.', 400);
        const inicio = mes + '-01';
        const soProprio = (sessao.role === 'professor' && (painel !== 'alunos' || !podeOperacao(cfg, sessao.role, 'outrasAgendas'))) ||
            (painel === 'alunos' && !podeOperacao(cfg, sessao.role, 'outrasAgendas'));
        await garantirHistoricoAgendamento();
        if (painel === 'metas') {
            const chaveMeta = req.nextUrl.searchParams.get('chaveMeta');
            if (chaveMeta !== null) {
                if (sessao.role !== 'admin') return erro('Não autorizado.', 403);
                if (!chaveMeta || chaveMeta.length > 160) return erro('Professor inválido.', 400);
                const aulas = await sql`
                    SELECT a.id, to_char(a.data, 'YYYY-MM-DD') AS data,
                        coalesce(nullif(a.aluno_nome,''), a.nome_aluno, 'Aluno') AS aluno,
                        a.materia, nullif(trim(a.feedback_professor), '') AS feedback,
                        to_char(coalesce(a.hora_inicio, a.horario), 'HH24:MI') AS inicio,
                        to_char(a.hora_fim, 'HH24:MI') AS fim,
                        coalesce(nullif(extract(epoch FROM (a.hora_fim - coalesce(a.hora_inicio, a.horario))) / 60, 0), a.duracao_minutos, 100)::int AS duracao,
                        (${cfg.prazoFeedback}::int IS NOT NULL AND ${hoje}::date > a.data + ${cfg.prazoFeedback}::int) AS vencido
                    FROM agendamentos a JOIN professores p ON p.id = a.professor_id
                    WHERE a.excluido_em IS NULL AND a.status IN ('realizado','concluido')
                      AND a.data >= ${inicio}::date AND a.data < ${inicio}::date + interval '1 month' AND a.data <= ${hoje}::date
                      AND coalesce(nullif(p.grupo_professor, ''), 'r4-' || p.id::text) = ${chaveMeta}
                    ORDER BY a.data DESC, a.id DESC
                `;
                return NextResponse.json({ aulas }, { headers: { 'Cache-Control': 'private, no-store' } });
            }
            const metas = await sql`
                SELECT coalesce(nullif(p.grupo_professor, ''), 'r4-' || p.id::text) AS chave,
                    min(p.nome) AS professor, count(*)::int AS total,
                    count(*) FILTER (WHERE nullif(trim(a.feedback_professor), '') IS NOT NULL)::int AS feitos,
                    count(*) FILTER (WHERE nullif(trim(a.feedback_professor), '') IS NULL
                        AND ${cfg.prazoFeedback}::int IS NOT NULL
                        AND ${hoje}::date > a.data + ${cfg.prazoFeedback}::int)::int AS vencidos
                FROM agendamentos a JOIN professores p ON p.id = a.professor_id
                WHERE a.excluido_em IS NULL AND a.status IN ('realizado','concluido')
                  AND a.data >= ${inicio}::date AND a.data < ${inicio}::date + interval '1 month' AND a.data <= ${hoje}::date
                  AND (NOT ${soProprio} OR EXISTS (SELECT 1 FROM professores v WHERE v.id = ${sessao.professor_id}
                    AND (v.id = p.id OR nullif(v.grupo_professor, '') = nullif(p.grupo_professor, ''))))
                GROUP BY 1 ORDER BY min(p.nome)
            `;
            return NextResponse.json({ metas });
        }
        const deslocamento = Math.max(0, Math.min(100000, Math.floor(Number(req.nextUrl.searchParams.get('offset')) || 0)));
        const busca = (req.nextUrl.searchParams.get('busca') || '').trim().slice(0, 100).toLowerCase();
        const unidade = Number(req.nextUrl.searchParams.get('unidade')) || 0;
        const status = req.nextUrl.searchParams.get('status') || '';
        const recepcao = painel === 'recepcao' && sessao.role !== 'professor';
        const params = req.nextUrl.searchParams;
        const excluidas = params.get('excluidas') === '1';
        if (excluidas && (!recepcao || !podeOperacao(cfg, sessao.role, 'agenda'))) return erro('Sem acesso às aulas excluídas.', 403);
        const termo = (chave: string) => recepcao ? (params.get(chave) || '').trim().slice(0, 100).toLowerCase() : '';
        const idsRecepcao = (chave: string) => recepcao
            ? (params.get(chave) || '').split(',').filter(id => /^[1-9][0-9]{0,15}$/.test(id)).join(',')
            : '';
        const professoresIds = idsRecepcao('professoresIds');
        const alunosIds = idsRecepcao('alunosIds');
        const diaValido = (valor: string) => /^20\d{2}-\d{2}-\d{2}$/.test(valor) &&
            Number.isFinite(Date.parse(valor)) && new Date(valor + 'T00:00:00Z').toISOString().slice(0, 10) === valor;
        const de = termo('de');
        const ate = termo('ate');
        if ((de && !diaValido(de)) || (ate && !diaValido(ate)) || (de && ate && ate < de)) return erro('Período inválido.', 400);
        if (de && ate && Date.parse(ate) - Date.parse(de) > 366 * 86400000) return erro('Escolha um período de até um ano.', 400);
        const limite = recepcao && params.get('exportar') === '1' ? 5001 : 51;
        const filtro = painel === 'alunos';
        const extratoProfessor = painel === 'recepcao' && sessao.role === 'professor';
        const filtroRepasse = extratoProfessor ? params.get('filtroRepasse') : null;
        const previsaoFiltro = filtroRepasse === 'previstas' ? true : filtroRepasse === 'apuradas' ? false : null;
        const condicaoRepasse = sql`(${previsaoFiltro}::boolean IS NULL OR previsao = ${previsaoFiltro}::boolean)`;
        const linhas = await sql`
            WITH escopo AS (
            SELECT a.id, a.aluno_id, coalesce(nullif(a.aluno_nome,''), nullif(a.nome_aluno,''), 'Aluno') AS aluno,
                al.nome_aluno AS aluno_cadastro, p.nome AS professor, p.id AS professor_id, u.nome AS unidade, a.unidade_id,
                a.materia, a.status, a.acompanhamento,
                r4_repasse_centavos(a, p)::float8 / 100 AS tarifa_repasse,
                r4_modalidade_repasse(a, p) AS modalidade_repasse,
                coalesce(to_jsonb(a)->>'modelo_cobranca','pos_pago') AS modelo_cobranca,
                coalesce(al.serie,a.serie,a.serie_aluno) AS serie, coalesce(al.colegio_nome,a.colegio_nome,a.colegio_aluno) AS colegio,
                coalesce(r.categoria,'') AS categoria, coalesce(r.convenio,'') AS convenio, coalesce(r.evento,'') AS evento,
                coalesce(r.entrada,'pendente') AS entrada, coalesce(r.saida,'pendente') AS saida,
                to_char(a.data,'YYYY-MM-DD') AS data,
                to_char(coalesce(a.hora_inicio, a.horario),'HH24:MI') AS inicio,
                to_char(a.hora_fim,'HH24:MI') AS fim,
                coalesce(nullif(extract(epoch FROM (a.hora_fim - coalesce(a.hora_inicio,a.horario))) / 60, 0), a.duracao_minutos, 100)::int AS duracao,
                CASE WHEN ${filtro} THEN a.feedback_professor END AS feedback,
                CASE WHEN ${filtro} THEN plano.plano END AS plano,
                CASE WHEN ${filtro} THEN plano.orientacoes END AS orientacoes,
                coalesce(a.status,'confirmado') IN ('agendado','confirmado','pendente','reservado') AS previsao
            FROM agendamentos a LEFT JOIN professores p ON p.id = a.professor_id
                LEFT JOIN unidades u ON u.id = a.unidade_id
                LEFT JOIN alunos al ON al.id = a.aluno_id
                LEFT JOIN r4_recepcao_registros r ON r.agendamento_id = a.id
                LEFT JOIN r4_planos_alunos plano ON plano.aluno_id = a.aluno_id
            WHERE (a.excluido_em IS NOT NULL) = ${excluidas} AND a.data >= coalesce(nullif(${de}, '')::date, ${inicio}::date)
              AND a.data < coalesce(nullif(${ate}, '')::date + 1, (${inicio}::date + interval '1 month')::date)
              AND (${termo('professorAtivo')} <> 'sim' OR coalesce(p.ativo,true))
              AND (${termo('alunoAtivo')} <> 'sim' OR coalesce(al.ativo,true))
              AND (strpos(lower(coalesce(p.nome,'')), ${termo('professor')}) > 0)
              AND (${professoresIds} = '' OR a.professor_id = ANY(string_to_array(${professoresIds}, ',')::bigint[]))
              AND (${alunosIds} = '' OR a.aluno_id = ANY(string_to_array(${alunosIds}, ',')::bigint[]))
              AND (strpos(lower(concat_ws(' ', a.aluno_nome,a.nome_aluno,al.nome_aluno)), ${termo('aluno')}) > 0)
              AND (strpos(lower(coalesce(a.materia,'')), ${termo('materia')}) > 0)
              AND strpos(lower(coalesce(al.serie,a.serie,a.serie_aluno,'')), ${termo('serie')}) > 0
              AND strpos(lower(coalesce(al.colegio_nome,a.colegio_nome,a.colegio_aluno,'')), ${termo('colegio')}) > 0
              AND (${termo('sala')} = '' OR a.unidade_id::text = ${termo('sala')})
              AND (${termo('modalidade')} = '' OR
                CASE WHEN u.unidade_presencial_id IS NOT NULL THEN 'online' ELSE 'presencial' END = ${termo('modalidade')})
              AND (strpos(lower(coalesce(r.categoria,'')), ${termo('categoria')}) > 0)
              AND (strpos(lower(coalesce(r.convenio,'')), ${termo('convenio')}) > 0)
              AND (strpos(lower(coalesce(r.evento,'')), ${termo('evento')}) > 0)
              AND (${termo('entrada')} = '' OR coalesce(r.entrada,'pendente') = ${termo('entrada')})
              AND (${termo('saida')} = '' OR coalesce(r.saida,'pendente') = ${termo('saida')})
              AND (${termo('acompanhamento')} = '' OR a.acompanhamento = (${termo('acompanhamento')} = 'sim'))
              AND (${termo('feedback')} = '' OR (nullif(trim(a.feedback_professor),'') IS NOT NULL) = (${termo('feedback')} = 'sim'))
              AND (${termo('dia')} = '' OR extract(dow FROM a.data)::text = ${termo('dia')})
              AND (${termo('periodo')} = '' OR CASE
                WHEN coalesce(a.hora_inicio,a.horario) < time '12:00' THEN 'manha'
                WHEN coalesce(a.hora_inicio,a.horario) < time '18:00' THEN 'tarde'
                ELSE 'noite' END = ${termo('periodo')})
              AND (NOT ${filtro} OR nullif(trim(a.feedback_professor), '') IS NOT NULL
                OR (a.status IN ('realizado', 'concluido') AND a.aluno_id IS NOT NULL))
              AND (${unidade} = 0 OR COALESCE(u.unidade_presencial_id, a.unidade_id) = ${unidade})
              AND (${status} = '' OR a.status = ${status} OR (${status} = 'realizado' AND a.status = 'concluido'))
              AND strpos(lower(concat_ws(' ', a.aluno_nome,a.nome_aluno,p.nome,a.materia,u.nome)), ${busca}) > 0
              AND (NOT ${filtro} OR ${podeOperacao(cfg, sessao.role, 'todosAlunos')} OR EXISTS (
                SELECT 1 FROM agendamentos anterior JOIN professores p2 ON p2.id = anterior.professor_id
                JOIN professores v ON v.id = ${sessao.professor_id}
                WHERE anterior.aluno_id = a.aluno_id AND anterior.excluido_em IS NULL
                  AND anterior.status IN ('realizado', 'concluido')
                  AND (v.id = p2.id OR nullif(v.grupo_professor,'') = nullif(p2.grupo_professor,''))
              ) OR (${sessao.role === 'professor'} AND a.aluno_id IS NULL AND EXISTS (
                SELECT 1 FROM professores v WHERE v.id = ${sessao.professor_id}
                AND (v.id = p.id OR nullif(v.grupo_professor,'') = nullif(p.grupo_professor,''))
              )))
              AND (NOT ${soProprio} OR EXISTS (SELECT 1 FROM professores v WHERE v.id = ${sessao.professor_id}
                AND (v.id = p.id OR nullif(v.grupo_professor,'') = nullif(p.grupo_professor,''))))
            ), financeiro AS (
                SELECT *,
                    CASE WHEN (previsao OR status IN ('realizado','concluido','desmarcado_com_cobranca'))
                          AND NOT (coalesce(status,'confirmado') = 'desmarcado_com_cobranca' AND ${cfg.desmarcadoSemRepasse})
                        THEN tarifa_repasse ELSE 0 END AS repasse,
                    CASE WHEN (previsao OR status IN ('realizado','concluido','desmarcado_com_cobranca')) AND NOT acompanhamento
                        AND modelo_cobranca = 'pos_pago'
                        THEN r4_valor_aula_centavos(duracao)::float8 / 100 ELSE 0 END AS cobrar
                FROM escopo
            )
            SELECT pagina.*, resumo.*, registro.excluido_em,
                coalesce(nullif(trim(to_jsonb(registro)->>'criado_por_nome'), ''), criacao.responsavel) AS criado_por,
                coalesce(nullif(to_jsonb(registro)->>'criado_em', '')::timestamptz, criacao.criado_em) AS criado_em,
                edicao.criado_em AS modificado_em
            FROM (
                SELECT (count(*) FILTER (WHERE ${condicaoRepasse}))::int AS total,
                    coalesce(sum(repasse) FILTER (WHERE previsao),0)::float8 AS repasse_previsto,
                    coalesce(sum(repasse) FILTER (WHERE NOT previsao),0)::float8 AS repasse_apurado,
                    coalesce(sum(cobrar),0)::int AS total_cobrar,
                    coalesce(sum(cobrar) FILTER (WHERE entrada = 'pendente'),0)::int AS a_receber,
                    coalesce(sum(cobrar) FILTER (WHERE entrada = 'baixado'),0)::int AS recebido,
                    coalesce(sum(cobrar) FILTER (WHERE entrada <> 'isento'),0)::int AS receita,
                    coalesce(sum(repasse) FILTER (WHERE saida <> 'isento'),0)::float8 AS custo,
                    coalesce(sum(repasse) FILTER (WHERE saida = 'pendente'),0)::float8 AS a_pagar,
                    coalesce(sum(duracao),0)::int AS minutos,
                    count(DISTINCT professor_id)::int AS professores,
                    count(DISTINCT materia)::int AS materias,
                    count(DISTINCT coalesce(aluno_id::text, aluno))::int AS alunos,
                    count(DISTINCT nullif(convenio,''))::int AS convenios
                FROM financeiro
            ) resumo
            LEFT JOIN LATERAL (
                SELECT * FROM financeiro
                WHERE ${condicaoRepasse}
                ORDER BY data DESC, inicio, id
                LIMIT ${limite} OFFSET ${limite === 51 ? deslocamento : 0}
            ) pagina ON true
            LEFT JOIN agendamentos registro ON ${recepcao && limite === 51} AND registro.id = pagina.id
            LEFT JOIN LATERAL (
                SELECT nullif(trim(h.responsavel), '') AS responsavel, h.criado_em
                FROM r4_agendamento_historico h
                WHERE h.agendamento_id = registro.id AND h.acao = 'Agendamento criado'
                ORDER BY h.id ASC
                LIMIT 1
            ) criacao ON true
            LEFT JOIN LATERAL (
                SELECT max(h.criado_em) AS criado_em
                FROM r4_agendamento_historico h
                WHERE h.agendamento_id = registro.id
                    AND cardinality(array_remove(h.campos, 'notificado_whatsapp')) > 0
                    AND h.criado_em > coalesce(nullif(to_jsonb(registro)->>'criado_em', '')::timestamptz, criacao.criado_em)
            ) edicao ON true
            ORDER BY pagina.data DESC, pagina.inicio, pagina.id
        `;
        const linhasPagina = linhas.filter((linha) => linha.id != null);
        if (limite > 51 && linhasPagina.length === limite) return erro('Refine os filtros para exportar até 5.000 aulas.', 400);
        const resultados = linhasPagina.slice(0, limite === 51 ? 50 : limite).map((linha) => {
            const situacao = normalizarStatusAulaR4(linha.status);
            if (filtro) return {
                id: linha.id, aluno_id: linha.aluno_id, aluno: linha.aluno, professor: linha.professor,
                unidade: linha.unidade, materia: linha.materia, data: linha.data, status: situacao,
                feedback: linha.feedback, plano: linha.plano, orientacoes: linha.orientacoes,
                inicio: cfg.exibirHorario ? linha.inicio : undefined, fim: cfg.exibirHorario ? linha.fim : undefined,
            };
            const { id, data, materia, repasse, previsao, modalidade_repasse } = linha;
            const materiaExibida = modalidade_repasse?.endsWith(' X') ? materia + ' X' : materia;
            if (sessao.role === 'professor') return { id, data, materia: materiaExibida, repasse, previsao, status: situacao, aluno: linha.aluno };
            return { id, data, materia: materiaExibida, repasse, previsao, status: situacao, aluno: linha.aluno,
                aluno_cadastro: linha.aluno_cadastro, professor: linha.professor, unidade: linha.unidade, inicio: linha.inicio, fim: linha.fim,
                cobrar: linha.cobrar, modelo_cobranca: linha.modelo_cobranca, acompanhamento: linha.acompanhamento, aluno_id: linha.aluno_id,
                professor_id: linha.professor_id, unidade_id: linha.unidade_id, duracao: linha.duracao,
                serie: linha.serie, colegio: linha.colegio, categoria: linha.categoria, convenio: linha.convenio,
                evento: linha.evento, entrada: linha.entrada, saida: linha.saida,
                ...(recepcao && limite === 51 ? {
                    excluidoEm: linha.excluido_em, criadoPor: linha.criado_por, createdAt: linha.criado_em, updatedAt: linha.modificado_em,
                } : {}) };
        });
        const primeira = linhas[0];
        const somas = filtro ? undefined : {
            repassePrevisto: primeira?.repasse_previsto ?? 0,
            repasseApurado: primeira?.repasse_apurado ?? 0,
            cobrar: sessao.role === 'professor' ? undefined : primeira?.total_cobrar ?? 0,
        };
        const resumo = recepcao ? {
            receber: primeira?.a_receber ?? 0, pagar: primeira?.a_pagar ?? 0,
            recebido: primeira?.recebido ?? 0,
            repasses: (primeira?.repasse_previsto ?? 0) + (primeira?.repasse_apurado ?? 0),
            repassePrevisto: primeira?.repasse_previsto ?? 0,
            repasseApurado: primeira?.repasse_apurado ?? 0,
            margem: (primeira?.receita ?? 0) - (primeira?.custo ?? 0),
            minutos: primeira?.minutos ?? 0,
            professores: primeira?.professores ?? 0, materias: primeira?.materias ?? 0,
            alunos: primeira?.alunos ?? 0, convenios: primeira?.convenios ?? 0,
        } : undefined;
        const bloqueios = recepcao && !excluidas && params.get('bloqueios') === '1' && limite === 51 && !deslocamento ? await sql`
            SELECT DISTINCT b.data::text AS data, b.hora_inicio::text AS inicio, b.hora_fim::text AS fim,
                p.nome AS professor, u.nome AS unidade,
                b.motivo AS motivo
            FROM r4_bloqueios_agenda b JOIN professores p ON p.id = b.professor_id JOIN unidades u ON u.id = p.unidade_id
            WHERE b.data BETWEEN coalesce(nullif(${de},'')::date, ${inicio}::date)
                AND coalesce(nullif(${ate},'')::date, (${inicio}::date + interval '1 month - 1 day')::date)
                AND (${unidade} = 0 OR COALESCE(u.unidade_presencial_id, p.unidade_id) = ${unidade})
                AND strpos(lower(p.nome), ${termo('professor')}) > 0
                AND (${professoresIds} = '' OR b.professor_id = ANY(string_to_array(${professoresIds}, ',')::bigint[]))
            ORDER BY data, inicio LIMIT 200
        ` : [];
        return NextResponse.json({ resultados, somas, resumo, bloqueios, total: primeira?.total ?? 0, temMais: limite === 51 && linhasPagina.length > 50 });
    } catch (e) {
        console.error('Operação do R4:', e);
        return erro('Não foi possível carregar os dados.', 500);
    }
}

export async function PUT(req: Request) {
    const sessao = await lerSessaoAdmin();
    if (!sessao || sessao.role !== 'admin') return erro('Acesso exclusivo do administrador.', sessao ? 403 : 401);
    try {
        const corpo = await req.json();
        const anterior = await lerOperacaoR4();
        if (corpo.escopo === 'fluxo-caixa' && (typeof corpo.atendimento !== 'boolean' || typeof corpo.professor !== 'boolean')) {
            return erro('Confira as permissões do Fluxo de Caixa.', 400);
        }
        const entrada = corpo.escopo === 'fluxo-caixa'
            ? { ...anterior, permissoes: {
                atendimento: { ...anterior.permissoes.atendimento, fluxoCaixa: corpo.atendimento },
                professor: { ...anterior.permissoes.professor, fluxoCaixa: corpo.professor },
            } }
            : corpo.escopo === 'portal'
            ? { ...anterior, antecedencia: corpo.cfg?.antecedencia }
            : corpo.escopo === 'agenda'
                ? { ...corpo.cfg, antecedencia: corpo.salvarAntecedencia === true ? corpo.cfg?.antecedencia : anterior.antecedencia }
                : corpo.cfg;
        const cfg = validarOperacao(entrada);
        if (!cfg) return erro('Confira os valores antes de salvar.', 400);
        await gravarOperacaoR4(cfg);
        return NextResponse.json({ cfg });
    } catch (e) {
        console.error('Salvar operação do R4:', e);
        return erro('Não foi possível salvar as configurações.', 500);
    }
}

export async function PATCH(req: Request) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return erro('Não autorizado.', 401);
    try {
        const cfg = await lerOperacaoR4();
        if (!podeOperacao(cfg, sessao.role, 'condutas')) return erro('Seu perfil não pode cadastrar orientações.', 403);
        const dados = await req.json();
        const aluno = Number(dados.aluno_id);
        if (!Number.isSafeInteger(aluno) || aluno <= 0 ||
            typeof dados.plano !== 'string' || typeof dados.orientacoes !== 'string' ||
            dados.plano.length > 5000 || dados.orientacoes.length > 5000) return erro('Dados do plano inválidos.', 400);
        const plano = dados.plano.trim();
        const orientacoes = dados.orientacoes.trim();
        if (cfg.exigirPlano && orientacoes && !plano) return erro('Cadastre o plano antes de registrar orientações.', 400);
        const [acesso] = await sql`
            SELECT al.id FROM alunos al WHERE al.id = ${aluno} AND (${podeOperacao(cfg, sessao.role, 'todosAlunos')} OR EXISTS (
                SELECT 1 FROM agendamentos a JOIN professores p ON p.id = a.professor_id
                JOIN professores v ON v.id = ${sessao.professor_id}
                WHERE a.aluno_id = al.id AND a.excluido_em IS NULL AND a.status IN ('realizado','concluido')
                    AND (v.id = p.id OR nullif(v.grupo_professor,'') = nullif(p.grupo_professor,''))
            ))
        `;
        if (!acesso) return erro('Aluno não disponível para seu perfil.', 404);
        await sql`INSERT INTO r4_planos_alunos (aluno_id, plano, orientacoes)
            VALUES (${aluno}, ${plano}, ${orientacoes})
            ON CONFLICT (aluno_id) DO UPDATE SET plano = excluded.plano, orientacoes = excluded.orientacoes, atualizado_em = now()`;
        return NextResponse.json({ sucesso: true });
    } catch (e) {
        console.error('Plano do aluno:', e);
        return erro('Não foi possível salvar o plano.', 500);
    }
}

export async function POST(req: Request) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return erro('Não autorizado.', 401);
    try {
        const cfg = await lerOperacaoR4();
        if (sessao.role === 'professor' || !podeOperacao(cfg, sessao.role, 'agenda')) return erro('Sem permissão para editar lançamentos.', 403);
        const { ids, campo, valor, somenteAulaDesvinculada } = await req.json();
        const campos = ['categoria', 'convenio', 'evento', 'entrada', 'saida'] as const;
        if (!Array.isArray(ids) || !ids.length || ids.length > 5000 ||
            ids.some((id) => !Number.isSafeInteger(id) || id <= 0) ||
            !campos.includes(campo) || typeof valor !== 'string' || valor.length > 100 ||
            (somenteAulaDesvinculada === true && (ids.length !== 1 || campo !== 'entrada' || valor !== 'baixado')) ||
            (['entrada', 'saida'].includes(campo) && !['pendente', 'baixado', 'isento'].includes(valor))) {
            return erro('Confira o campo e as aulas selecionadas.', 400);
        }
        await garantirHistoricoAgendamento();
        const comandos = sql`
            WITH afetados AS (
                INSERT INTO r4_recepcao_registros (agendamento_id, categoria, convenio, evento, entrada, saida, atualizado_por)
                SELECT id, CASE WHEN ${campo} = 'categoria' THEN ${valor} ELSE '' END,
                    CASE WHEN ${campo} = 'convenio' THEN ${valor} ELSE '' END,
                    CASE WHEN ${campo} = 'evento' THEN ${valor} ELSE '' END,
                    CASE WHEN ${campo} = 'entrada' THEN ${valor} ELSE 'pendente' END,
                    CASE WHEN ${campo} = 'saida' THEN ${valor} ELSE 'pendente' END, ${sessao.nome}
                FROM agendamentos a WHERE id = ANY(${ids}::bigint[]) AND excluido_em IS NULL
                  AND (NOT ${somenteAulaDesvinculada === true} OR (
                    a.modelo_cobranca = 'pos_pago' AND NOT coalesce(a.acompanhamento,false)
                    AND a.status IN ('agendado','confirmado','pendente','reservado','realizado','concluido','desmarcado_com_cobranca')
                    AND NOT EXISTS (SELECT 1 FROM r4_cobranca_aulas i JOIN r4_cobrancas c ON c.id=i.cobranca_id
                        WHERE i.aula_id=a.id AND c.estado <> 'cancelado')
                  ))
                ON CONFLICT (agendamento_id) DO UPDATE SET
                    categoria = CASE WHEN ${campo} = 'categoria' THEN excluded.categoria ELSE r4_recepcao_registros.categoria END,
                    convenio = CASE WHEN ${campo} = 'convenio' THEN excluded.convenio ELSE r4_recepcao_registros.convenio END,
                    evento = CASE WHEN ${campo} = 'evento' THEN excluded.evento ELSE r4_recepcao_registros.evento END,
                    entrada = CASE WHEN ${campo} = 'entrada' THEN excluded.entrada ELSE r4_recepcao_registros.entrada END,
                    saida = CASE WHEN ${campo} = 'saida' THEN excluded.saida ELSE r4_recepcao_registros.saida END,
                    atualizado_por = excluded.atualizado_por, atualizado_em = now()
                WHERE NOT ${somenteAulaDesvinculada === true} OR r4_recepcao_registros.entrada = 'pendente'
                RETURNING agendamento_id
            ), historico AS (
                INSERT INTO r4_agendamento_historico (agendamento_id, acao, responsavel)
                SELECT agendamento_id, ${'Recepção: ' + campo + ' → ' + (valor || 'sem classificação')}, ${sessao.nome} FROM afetados
            )
            SELECT count(*)::int AS total FROM afetados
        `;
        const [resultado] = somenteAulaDesvinculada === true
            ? (await sql.transaction([sql`LOCK TABLE agendamentos IN SHARE ROW EXCLUSIVE MODE`, comandos]))[1]
            : await comandos;
        return NextResponse.json({ total: resultado.total });
    } catch (e) {
        if (e instanceof Error && e.message === 'R4_BAIXA_VINCULADA') {
            return erro('A seleção inclui aulas pré-pagas ou vinculadas a um fechamento. Use Pix e fechamento para registrar o pagamento.', 409);
        }
        console.error('Atualização da recepção:', e);
        return erro('Não foi possível salvar os lançamentos.', 500);
    }
}

