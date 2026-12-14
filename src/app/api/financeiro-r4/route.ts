import { sql } from '@/lib/db';
import { buscarSaldosPacotes } from '@/lib/pacotesSaldoDb';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import { lerSessaoCliente, buscarFamiliaPorTelefone } from '@/lib/cliente-auth';
import { prepararOperacaoR4, lerOperacaoR4 } from '@/lib/operacao-r4-db';
import { podeOperacao } from '@/lib/operacao-r4';
import { obterAgoraBahia } from '@/lib/horarios-reforco';

function erro(error: string, status: number) {
    return Response.json({ error }, { status });
}

async function acesso(familia: boolean, aluno: number) {
    if (familia) {
        const sessao = await lerSessaoCliente();
        if (!sessao) return null;
        const { alunos } = await buscarFamiliaPorTelefone(sessao.telefone);
        return alunos.some((a) => a.id === aluno) ? { operador: 'Portal do Aluno', admin: false } : null;
    }
    const sessao = await lerSessaoAdmin();
    if (!sessao || sessao.role === 'professor' || !podeOperacao(await lerOperacaoR4(), sessao.role, 'agenda')) return null;
    return { operador: sessao.nome + ' · Conta ' + sessao.id, admin: sessao.role === 'admin' };
}

const idValido = (id: number) => Number.isSafeInteger(id) && id > 0;
const diaValido = (data: unknown): data is string => typeof data === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(data) && Number.isFinite(Date.parse(data)) &&
    new Date(data).toISOString().slice(0, 10) === data;

async function financeiroDaAula(id: number) {
    if (!idValido(id)) return erro('Aula inválida.', 400);
    if (!await acesso(false, 0)) return erro('Acesso restrito.', 403);
    const cfg = await lerOperacaoR4();
    try {
        const [aula] = await sql`
            SELECT a.aluno_id, a.modelo_cobranca, coalesce(a.acompanhamento,false) AS acompanhamento,
                coalesce(r.entrada,'pendente') AS entrada, coalesce(r.saida,'pendente') AS saida,
                coalesce(r.convenio,'') AS convenio, credito.estado AS cobertura, a.status,
                coalesce(credito.valor, vinculo.valor, r4_valor_aula_centavos(d.duracao)) AS valor,
                CASE WHEN a.status IN ('agendado','confirmado','pendente','reservado','realizado','concluido','desmarcado_com_cobranca')
                    AND NOT (a.status = 'desmarcado_com_cobranca' AND ${cfg.desmarcadoSemRepasse})
                    THEN r4_repasse_centavos(a, p) ELSE 0 END AS repasse,
                r4_modalidade_repasse(a, p) AS modalidade_repasse, vinculo.cobranca
            FROM agendamentos a LEFT JOIN professores p ON p.id = a.professor_id
            CROSS JOIN LATERAL (SELECT coalesce(nullif(extract(epoch FROM (a.hora_fim-coalesce(a.hora_inicio,a.horario)))/60,0)::int,
                a.duracao_minutos,100) AS duracao) d
            LEFT JOIN r4_recepcao_registros r ON r.agendamento_id = a.id
            LEFT JOIN r4_creditos_aula credito ON credito.aula_id = a.id
            LEFT JOIN LATERAL (
                SELECT CASE WHEN c.modelo='pre_pago' AND c.estado='pendente' AND c.vencimento < ${obterAgoraBahia().dataISO}::date
                    THEN i.avulso ELSE i.valor END AS valor,
                    jsonb_build_object('id', c.id::text, 'estado', c.estado, 'total',
                        CASE WHEN c.modelo='pre_pago' AND c.estado='pendente' AND c.vencimento < ${obterAgoraBahia().dataISO}::date
                            THEN sum(it.avulso) ELSE c.total END,
                        'aulas', jsonb_agg(jsonb_build_object('id', outras.id::text, 'data', outras.data::text, 'materia', outras.materia)
                            ORDER BY outras.data, outras.id)) AS cobranca
                FROM r4_cobranca_aulas i JOIN r4_cobrancas c ON c.id=i.cobranca_id
                JOIN r4_cobranca_aulas it ON it.cobranca_id=c.id JOIN agendamentos outras ON outras.id=it.aula_id
                WHERE i.aula_id=a.id AND c.estado <> 'cancelado'
                GROUP BY c.id,i.valor,i.avulso
                ORDER BY c.id DESC LIMIT 1
            ) vinculo ON true
            WHERE a.id=${id} AND a.excluido_em IS NULL`;
        return aula ? Response.json(aula, { headers: { 'Cache-Control': 'private, no-store' } }) : erro('Aula indisponível.', 404);
    } catch {
        return erro('Não foi possível carregar os valores desta aula.', 503);
    }
}

export async function GET(req: Request) {
    const parametros = new URL(req.url).searchParams;
    if (parametros.has('aula')) return financeiroDaAula(Number(parametros.get('aula')));
    const familia = parametros.get('familia') === '1';
    const incluirPacotes = !familia && parametros.get('pacotes') === '1';
    const aluno = Number(parametros.get('aluno'));
    if (!familia && !idValido(aluno) && aluno !== 0) return erro('Selecione o aluno.', 400);
    const sessao = familia ? await lerSessaoCliente() : null;
    const conta = sessao ? (await buscarFamiliaPorTelefone(sessao.telefone)).responsavelId : null;
    const permissao = familia ? (conta ? { admin: false } : null) : await acesso(false, aluno);
    if (!permissao) return erro('Acesso restrito.', 403);

    const mes = (parametros.get('mes') || obterAgoraBahia().dataISO.slice(0, 7)) + '-01';
    if (!diaValido(mes)) return erro('Mês inválido.', 400);
    try {
        if (!familia && !aluno) {
            const busca = (parametros.get('busca') || '').trim().slice(0, 100);
            const alunos = await sql`SELECT id, nome_aluno, serie, colegio_nome FROM alunos
                WHERE strpos(lower(nome_aluno),lower(${busca})) > 0 OR ${busca} = ''
                ORDER BY nome_aluno,id LIMIT 50`;
            const [avisos] = await sql`SELECT count(*)::int AS total FROM r4_creditos_avisos WHERE lido_em IS NULL`;
            const recentes = await sql`SELECT v.id, v.aluno_id, a.nome_aluno, v.mensagem
                FROM r4_creditos_avisos v JOIN alunos a ON a.id=v.aluno_id
                WHERE v.lido_em IS NULL ORDER BY v.id DESC LIMIT 15`;
            const saldos = incluirPacotes ? await buscarSaldosPacotes(alunos.map(a => Number(a.id)), mes) : null;
            return Response.json({ alunos: alunos.map(a => ({ ...a, saldoPacote: saldos?.get(Number(a.id)) })), avisos: avisos.total, recentes });
        }
        const [[carteira], aulas, cobrancas, movimentos, avisos, reposicoes, [preco]] = await Promise.all([
            familia ? sql`SELECT r4_saldo_familia(${conta},${mes}::date) AS saldo,
                coalesce(sum(c.valor) FILTER (WHERE c.estado <> 'consumido'),0) AS comprometido,
                coalesce(sum(c.valor) FILTER (WHERE c.estado = 'consumido'),0) AS consumido
                FROM r4_creditos_aula c
                JOIN LATERAL (SELECT m.responsavel_id, m.competencia FROM r4_creditos_movimentos m
                    WHERE m.aula_id=c.aula_id AND m.tipo='compromisso' ORDER BY m.id DESC LIMIT 1) dono
                    ON dono.responsavel_id=${conta} AND dono.competencia=${mes}::date` : sql`SELECT a.modelo_cobranca, r4_saldo_aluno(a.id,${mes}::date) AS saldo,
                coalesce(sum(c.valor) FILTER(WHERE c.estado <> 'consumido'),0) AS comprometido,
                coalesce(sum(c.valor) FILTER(WHERE c.estado='consumido'),0) AS consumido
                FROM alunos a LEFT JOIN r4_creditos_aula c ON c.aluno_id=a.id AND EXISTS (SELECT 1 FROM r4_creditos_movimentos m WHERE m.aula_id=c.aula_id AND m.tipo='compromisso' AND m.competencia=${mes}::date)
                WHERE a.id=${aluno} GROUP BY a.id`,
            sql`SELECT a.id,a.aluno_id,coalesce(nullif(trim(a.aluno_nome),''), aluno_aula.nome_aluno) AS aluno_nome,a.data::text,a.materia,a.status,a.modelo_cobranca,
                c.estado AS cobertura,c.valor, coalesce(p.pendente,false) AS em_cobranca,
                to_char(coalesce(a.hora_inicio,a.horario),'HH24:MI') AS inicio,
                to_char(a.hora_fim,'HH24:MI') AS fim, pend.centavos AS pendente_centavos,
                EXISTS (SELECT 1 FROM r4_recepcao_registros r WHERE r.agendamento_id=a.id AND r.entrada IN ('baixado','isento'))
                OR EXISTS (SELECT 1 FROM r4_cobranca_aulas i JOIN r4_cobrancas b ON b.id=i.cobranca_id
                    WHERE i.aula_id=a.id AND b.estado='pago') AS quitada,
                r4_valor_aula_centavos(coalesce(nullif(extract(epoch FROM (a.hora_fim-coalesce(a.hora_inicio,a.horario)))/60,0)::int,a.duracao_minutos,100)) AS avulso
                FROM agendamentos a LEFT JOIN alunos aluno_aula ON aluno_aula.id=a.aluno_id
                LEFT JOIN r4_creditos_aula c ON c.aula_id=a.id
                LEFT JOIN r4_pendencias_familia(${conta},${mes}::date) pend ON pend.aula_id=a.id
                LEFT JOIN LATERAL (SELECT true AS pendente FROM r4_cobranca_aulas i JOIN r4_cobrancas b ON b.id=i.cobranca_id
                    WHERE i.aula_id=a.id AND b.estado='pendente' LIMIT 1) p ON true
                WHERE (CASE WHEN ${familia} THEN aluno_aula.responsavel_id=${conta} ELSE a.aluno_id=${aluno} END) AND a.data>=${mes}::date AND a.data<${mes}::date+interval '1 month'
                    AND (a.excluido_em IS NULL OR (NOT ${familia} AND c.estado='revisao'))
                    AND NOT coalesce(a.acompanhamento,false) ORDER BY a.data,a.hora_inicio,a.id`,
            sql`SELECT c.id,c.competencia::text,c.modelo,c.estado,c.vencimento::text,c.total,
                CASE WHEN c.modelo='pre_pago' AND c.estado='pendente' AND c.vencimento < (now() AT TIME ZONE 'America/Bahia')::date
                    THEN sum(i.avulso) ELSE c.total END AS valor_atual
                FROM r4_cobrancas c JOIN r4_cobranca_aulas i ON i.cobranca_id=c.id
                WHERE (CASE WHEN ${familia} THEN EXISTS (SELECT 1 FROM alunos f WHERE f.id=c.aluno_id AND f.responsavel_id=${conta})
                    ELSE c.aluno_id=${aluno} END) AND c.competencia=${mes}::date GROUP BY c.id ORDER BY c.id DESC`,
            sql`SELECT id,tipo,valor,delta,aula_id,criado_em,CASE WHEN NOT ${familia} THEN operador END AS operador,
                    CASE WHEN NOT ${familia} THEN nota WHEN referencia LIKE 'pacote-atendimento:%'
                    THEN split_part(nota,' · ',1) || ' · ' || split_part(nota,' · ',2) END AS nota FROM r4_creditos_movimentos
                WHERE (CASE WHEN ${familia} THEN responsavel_id=${conta} ELSE aluno_id=${aluno} END)
                AND competencia=${mes}::date ORDER BY id DESC LIMIT 30`,
            familia ? [] : sql`SELECT id,aula_id,mensagem FROM r4_creditos_avisos
                WHERE aluno_id=${aluno} AND lido_em IS NULL ORDER BY id DESC LIMIT 30`,
            familia ? [] : sql`SELECT m.id,m.valor,m.aula_id FROM r4_creditos_movimentos m
                WHERE m.aluno_id=${aluno} AND m.tipo IN ('liberacao','estorno')
                AND NOT EXISTS (SELECT 1 FROM r4_creditos_reposicoes r WHERE r.movimento_id=m.id)
                ORDER BY m.id DESC LIMIT 50`,
            sql`SELECT r4_valor_aula_centavos(100) AS avulso`,
        ]);
        if (!carteira) return erro('Aluno não encontrado.', 404);
        const [cadastro] = familia ? [] : await sql`SELECT nome_aluno, serie, colegio_nome FROM alunos WHERE id = ${aluno}`;
        const saldoPacote = incluirPacotes ? (await buscarSaldosPacotes([aluno], mes)).get(aluno) : undefined;
        return Response.json({ cadastro, saldoPacote, carteira, pacoteAvulso: Number(preco.avulso), aulas, cobrancas, movimentos, avisos, reposicoes, admin: permissao.admin,
            chavePix: familia && cobrancas.some((c) => c.modelo === 'pre_pago' && c.estado === 'pendente')
                ? process.env.R4_PIX_CHAVE?.trim() || null : null }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch {
        return erro('Não foi possível carregar o financeiro. Confira as migrações financeiras.', 503);
    }
}

export async function POST(req: Request) {
    const d = await req.json().catch(() => null);
    const aluno = Number(d?.aluno);
    if (!idValido(aluno)) return erro('Selecione o aluno.', 400);
    const familia = d.familia === true;
    const permissao = await acesso(familia, aluno);
    if (!permissao || (familia && d.acao !== 'solicitarPix')) return erro('Acesso restrito.', 403);
    const { operador, admin } = permissao;
    const hoje = obterAgoraBahia().dataISO;
    const id = Number(d.id);
    const valor = Number(d.valor);
    const nota = typeof d.nota === 'string' ? d.nota.trim().slice(0, 250) : '';
    const referencia = typeof d.referencia === 'string' ? d.referencia.trim().slice(0, 120) : '';

    try {
        if (d.acao === 'modelo' && ['pre_pago','pos_pago'].includes(d.modelo)) {
            await sql.transaction([
                sql`SELECT r4_travar_carteira(${aluno})`,
                sql`SELECT set_config('r4.ator_agenda', ${operador}, true)`,
                sql`UPDATE alunos SET modelo_cobranca=${d.modelo} WHERE id=${aluno}`,
            ]);
        } else if (d.acao === 'solicitarPix' || d.acao === 'fecharMes') {
            const tipo = d.acao === 'solicitarPix' ? 'pre_pago' : 'pos_pago';
            const ids = Array.isArray(d.aulas) ? [...new Set<number>(d.aulas.map(Number))] : [];
            const mes = d.mes + '-01';
            const venc = familia ? hoje : d.vencimento;
            if (!diaValido(mes) || !diaValido(venc) ||
                (tipo === 'pre_pago' && (!ids.length || ids.length > 60 || !ids.every(idValido)))) return erro('Confira as aulas e o vencimento.', 400);
            await prepararOperacaoR4();
            await sql.transaction([
                sql`LOCK TABLE agendamentos IN SHARE ROW EXCLUSIVE MODE`,
                sql`SELECT r4_criar_cobranca(${aluno},${tipo},${mes}::date,${venc}::date,${ids}::bigint[],${operador})`,
            ]);
        } else if (d.acao === 'baixar' && idValido(id) && Number.isInteger(valor) && valor > 0 && valor <= 10000000 && referencia && diaValido(d.dataPagamento)) {
            await prepararOperacaoR4();
            const [, linhas] = await sql.transaction([
                sql`LOCK TABLE agendamentos IN SHARE ROW EXCLUSIVE MODE`,
                sql`SELECT r4_confirmar_cobranca(id,${valor},${referencia},${operador},${d.dataPagamento}::date)
                    FROM r4_cobrancas WHERE id=${id} AND aluno_id=${aluno}`,
            ]);
            if (!linhas.length) return erro('Cobrança indisponível.', 404);
        } else if (d.acao === 'cancelarCobranca' && idValido(id)) {
            const [, linhas] = await sql.transaction([
                sql`SELECT r4_travar_carteira(${aluno})`,
                sql`UPDATE r4_cobrancas SET estado='cancelado',operador=${operador}
                    WHERE id=${id} AND aluno_id=${aluno} AND estado='pendente' RETURNING id`,
            ]);
            if (!linhas.length) return erro('A cobrança já foi encerrada.', 409);
        } else if (d.acao === 'cobrir' && idValido(id)) {
            const reposicao = d.reposicao ? Number(d.reposicao) : null;
            if (reposicao !== null && !idValido(reposicao)) return erro('Reposição inválida.', 400);
            const [, , linhas] = await sql.transaction([
                sql`LOCK TABLE agendamentos IN SHARE ROW EXCLUSIVE MODE`,
                sql`SELECT r4_travar_carteira(${aluno})`,
                sql`WITH candidata AS (
                    SELECT a.id,r4_valor_aula_centavos(coalesce(
                        nullif(extract(epoch FROM (a.hora_fim-coalesce(a.hora_inicio,a.horario)))/60,0)::int,a.duracao_minutos,100)) AS valor,
                        CASE WHEN a.status IN ('realizado','concluido','desmarcado_com_cobranca') THEN 'consumido' ELSE 'reservado' END AS estado
                    FROM agendamentos a WHERE a.id=${id} AND a.aluno_id=${aluno} AND a.modelo_cobranca='pre_pago'
                        AND a.excluido_em IS NULL AND NOT coalesce(a.acompanhamento,false)
                        AND coalesce(a.status,'confirmado') IN ('agendado','confirmado','reservado','pendente','realizado','concluido','desmarcado_com_cobranca')
                        AND NOT EXISTS (SELECT 1 FROM r4_cobranca_aulas i JOIN r4_cobrancas b ON b.id=i.cobranca_id
                            WHERE i.aula_id=a.id AND b.estado='pendente')
                ), origem AS (
                    SELECT m.id,m.valor FROM r4_creditos_movimentos m JOIN agendamentos a ON a.id=m.aula_id
                    CROSS JOIN candidata
                    WHERE m.id=${reposicao} AND m.aluno_id=${aluno} AND m.tipo IN ('liberacao','estorno')
                        AND m.aula_id <> candidata.id
                        AND r4_valor_aula_centavos(coalesce(nullif(extract(epoch FROM (a.hora_fim-coalesce(a.hora_inicio,a.horario)))/60,0)::int,
                            a.duracao_minutos,100)) = candidata.valor
                        AND NOT EXISTS (SELECT 1 FROM r4_creditos_reposicoes r WHERE r.movimento_id=m.id)
                ), cobertura AS (
                    INSERT INTO r4_creditos_aula(aula_id,aluno_id,valor,estado)
                    SELECT candidata.id,${aluno},coalesce(origem.valor,candidata.valor),estado FROM candidata LEFT JOIN origem ON true
                    WHERE (${reposicao}::bigint IS NULL OR origem.id IS NOT NULL)
                        AND r4_saldo_aluno(${aluno},(SELECT data FROM agendamentos WHERE id=${id}))>=coalesce(origem.valor,candidata.valor)
                    ON CONFLICT DO NOTHING RETURNING *
                ), vinculo AS (
                    INSERT INTO r4_creditos_reposicoes(movimento_id,aula_id,autorizado_por)
                    SELECT origem.id,cobertura.aula_id,${operador} FROM origem CROSS JOIN cobertura
                )
                INSERT INTO r4_creditos_movimentos(aluno_id,tipo,delta,valor,aula_id,operador)
                    SELECT aluno_id,'compromisso',-valor,valor,aula_id,${operador} FROM cobertura
                    UNION ALL SELECT aluno_id,'consumo',0,valor,aula_id,${operador} FROM cobertura WHERE estado='consumido'
                    RETURNING id`,
            ]);
            if (!linhas.length) return erro('Confira o saldo e, na reposição, escolha uma aula da mesma duração.', 409);
        } else if (d.acao === 'estornar' && idValido(id) && nota) {
            const [, linhas] = await sql.transaction([
                sql`SELECT r4_travar_carteira(${aluno})`,
                sql`WITH liberacao AS (DELETE FROM r4_creditos_aula WHERE aula_id=${id} AND aluno_id=${aluno} AND estado='revisao' RETURNING *)
                    INSERT INTO r4_creditos_movimentos(aluno_id,tipo,delta,valor,aula_id,operador,nota)
                    SELECT aluno_id,'estorno',valor,valor,aula_id,${operador},${nota} FROM liberacao RETURNING id`,
            ]);
            if (!linhas.length) return erro('Aula sem crédito em revisão.', 409);
        } else if (['reembolso','correcao'].includes(d.acao) && admin && nota && referencia &&
            Number.isInteger(valor) && valor !== 0 && Math.abs(valor) <= 10000000 && (d.acao !== 'reembolso' || valor > 0)) {
            const delta = d.acao === 'reembolso' ? -valor : valor;
            const [, linhas] = await sql.transaction([
                sql`SELECT r4_travar_carteira(${aluno})`,
                sql`INSERT INTO r4_creditos_movimentos(aluno_id,tipo,delta,valor,operador,nota,referencia,competencia)
                    SELECT ${aluno},${d.acao},${delta},${Math.abs(valor)},${operador},${nota},${referencia},${d.mes + "-01"}::date
                    WHERE r4_saldo_aluno(${aluno},${d.mes + "-01"}::date)+${delta}>=0 RETURNING id`,
            ]);
            if (!linhas.length) return erro('Saldo disponível insuficiente.', 409);
        } else if (d.acao === 'lerAviso' && idValido(id)) {
            await sql`UPDATE r4_creditos_avisos SET lido_em=now() WHERE id=${id} AND aluno_id=${aluno} AND lido_em IS NULL`;
        } else return erro('Confira os campos da operação.', 400);
        return Response.json({ sucesso: true });
    } catch (falha) {
        const codigo = (falha as { code?: string }).code;
        if (codigo === '23505') return erro('Já existe um lançamento para essa referência ou competência.', 409);
        if (codigo === 'P0001' && falha instanceof Error) return erro(falha.message, 409);
        return erro('Não foi possível concluir a operação. Confira as migrações financeiras.', 503);
    }
}
