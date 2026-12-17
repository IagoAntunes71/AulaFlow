import { validarPlanoAntecipado } from '@/lib/pagamento-antecipado-agendamento';
import { despacharPushAluno } from '@/lib/push-aluno-fila';
import { buscarSaldosPacotes } from '@/lib/pacotesSaldoDb';
import { datasRecorrenciaMapa, type ConflitoMapa } from '@/lib/recorrencia-mapa';
import { randomUUID } from 'node:crypto';
import { dadosEvolucao, enviarEvolucao } from '@/lib/evolucao-whatsapp';
import { montarEvolucao, TOPICOS_EVOLUCAO } from '@/lib/evolucao-modelo';
import { consultarDestinoLembrete, enviarLembreteAula, solicitarConfirmacaoAula } from '@/lib/lembretes-whatsapp';
import { SERIES_ESCOLARES } from '@/lib/cliente-helpers';
import { garantirTabelasClientesEColegios } from '@/app/api/cliente/route';
import { unidadeOnline } from '@/lib/unidade-online';
import { lerOperacaoR4, professorDaAula } from '@/lib/operacao-r4-db';
import { podeOperacao } from '@/lib/operacao-r4';
import { obterAgoraBahia, adicionarDiasISO } from '@/lib/horarios-reforco';
import { after, NextRequest, NextResponse } from 'next/server';
import { despacharPushDeAgendamento } from '@/lib/push-fila';
import { sql } from '@/lib/db';
import { lerSessaoAdmin, type SessaoAdmin } from '@/lib/admin-auth';
import { garantirStatusAgendamentoR4 } from '@/lib/agendamento-status-schema';
import { garantirHistoricoAgendamento } from '@/lib/agendamento-historico';
import { materiaBase, materiasBase, rotuloMateriaAula } from '@/lib/materia-aula';
import { LISTA_STATUS_AULA_R4 } from '@/lib/agenda-status-r4';
import { horaParaMinutos, minutosParaHora } from '@/lib/horarios-reforco';

async function garantirColunasExtrasAgendamento() {
    await garantirHistoricoAgendamento();
    await garantirStatusAgendamentoR4();
    await sql`ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS duracao_minutos INTEGER DEFAULT 100`;
    await sql`ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS feedback_professor TEXT`;
    await sql`ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS criado_por_nome TEXT`;
}

export async function POST(req: NextRequest) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) {
        return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
    }


    try {
        await garantirColunasExtrasAgendamento();
        const cfg = await lerOperacaoR4();
        if (!podeOperacao(cfg, sessao.role, 'agenda')) return erro('Seu perfil não pode criar aulas.', 403);
        const body = await req.json();
        if (body?.acao === 'enviarLembrete' || body?.acao === 'enviarConfirmacao') {
            if (sessao.role === 'professor') return erro('Seu perfil não pode enviar mensagens de aula.', 403);
            const id = Number(body.id);
            if (!idValido(id) || typeof body.destino !== 'string' || typeof body.versao !== 'string' || !/^\d{1,18}$/.test(body.versao)) {
                return erro('Informe a aula e seu destinatário.', 400);
            }
            const responsavel = sessao.nome + ' · Conta ' + sessao.id;
            const origem = process.env.R4_URL_PUBLICA ||
                (process.env.VERCEL_PROJECT_PRODUCTION_URL && 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL) ||
                req.nextUrl.origin;
            const resultado = body.acao === 'enviarConfirmacao'
                ? await solicitarConfirmacaoAula(id, body.destino, body.versao, responsavel, origem, cfg.antecedencia)
                : await enviarLembreteAula(id, { responsavel, destino: body.destino, versao: body.versao });
            return resultado.erro
                ? NextResponse.json({ error: resultado.erro }, { status: 409 })
                : NextResponse.json(resultado);
        }
        const modalidade = body?.modalidade_pagamento === undefined
            ? (body?.usarPacoteMapa === true && sessao.role !== 'professor' ? 'pacote' : undefined)
            : body.modalidade_pagamento;
        if (modalidade !== undefined && (!['pacote', 'antecipado'].includes(modalidade) ||
            body.usarPacoteMapa !== true || sessao.role === 'professor')) {
            return erro('Modalidade de pagamento inválida para este agendamento.', 400);
        }
        const acompanhamento = body?.acompanhamento === true;
        if (acompanhamento && !cfg.acompanhamento) return erro('Aulas de acompanhamento estão desativadas.', 403);

        let unidadeId = Number(body?.unidade_id || 0);
        const professorId = Number(body?.professor_id || 0);
        const materia = materiaBase(String(body?.materia || ''));
        const data = String(body?.data || '').trim();
        const horaInicio = String(body?.hora_inicio || '').trim();
        const duracaoMinutos = Number(body?.duracao_minutos || 100);
        const observacoes = String(body?.observacoes || '').trim() || null;
        const status = String(body?.status || 'confirmado').trim();
        const recorrencia = Math.min(Math.max(Math.floor(Number(body?.recorrencia_semanas) || 1), 1), 52);

        if (!cfg.status[status]?.ativo || (sessao.role === 'professor' && !['agendado', 'confirmado'].includes(status))) return erro('Status indisponível.', 400);
        if (!dataISOValida(data)) return erro('Data inválida.', 400);
        if (sessao.role !== 'admin' && cfg.bloquearRetroativo && data < obterAgoraBahia().dataISO) return erro('Agendamento retroativo bloqueado.', 403);
        if (!unidadeId && !cfg.unidadeObrigatoria) {
            const [prof] = await sql`SELECT unidade_id FROM professores WHERE id = ${professorId}`;
            unidadeId = prof?.unidade_id || 0;
        }

        if (!unidadeId || !professorId || !materia || !data || !horaInicio) {
            return NextResponse.json(
                { error: 'Preencha unidade, professor, matéria, data e horário.' },
                { status: 400 }
            );
        }

        if (!Number.isInteger(duracaoMinutos) || duracaoMinutos < 10 || duracaoMinutos > 300 ||
            !/^([01]\d|2[0-3]):[0-5]\d$/.test(horaInicio) || horaParaMinutos(horaInicio) + duracaoMinutos >= 1440) {
            return erro('Horário ou duração inválidos.', 400);
        }
        const [destino] = await sql`SELECT p.id, p.grupo_professor, p.materias FROM professores p JOIN unidades u ON u.id = ${unidadeId}
            WHERE p.id = ${professorId} AND p.unidade_id IN (u.id, u.unidade_presencial_id) AND p.ativo AND u.ativa`;
        if (!destino || !materiasBase(destino.materias).includes(materia)) {
            return erro('Selecione uma matéria cadastrada para o professor.', 400);
        }

        if (sessao.role === 'professor' && !professorDaAula(await professorVinculado(sessao), { id: destino.id, grupo_professor: destino.grupo_professor })) {
            return erro('Você só pode agendar na sua própria agenda.', 403);
        }
        const extras: unknown = body.alunos_adicionais ?? [];
        const principal = Number(body.aluno_id || 0);
        if (!Array.isArray(extras) || extras.length > 3 || !extras.every(idValido) ||
            new Set(extras).size !== extras.length || extras.includes(principal) ||
            (extras.length && (!principal || body.novo_aluno))) return erro('Selecione até quatro alunos distintos já cadastrados.', 400);
        if (principal && !idValido(principal)) return erro('Aluno inválido.', 400);
        const ids = principal ? [principal, ...extras] : [];
        for (const id of ids) {
            if (!podeOperacao(cfg, sessao.role, 'todosAlunos') && !await alunoAtendidoPor(sessao, id)) {
                return erro('Aluno fora do seu acesso.', 403);
            }
        }
        const prePagos = body.usarPacoteMapa === true && ids.length
            ? (await sql`SELECT id FROM alunos WHERE id = ANY(${ids}::int[]) AND modelo_cobranca <> 'pos_pago'`).map(aluno => Number(aluno.id))
            : ids;
        const candidatas = body.recorrencia ? datasRecorrenciaMapa(data, body.recorrencia) :
            Array.from({ length: recorrencia }, (_, indice) => adicionarDiasISO(data, indice * 7));
        if (!candidatas.length) return erro('Confira os dias e a data final da recorrência.', 400);
        const horaFim = minutosParaHora(horaParaMinutos(horaInicio) + duracaoMinutos);
        const recorrenciaRevisada = Boolean(body.recorrencia && body.recorrencia.modo !== 'unica');
        const verificarProfessor = recorrenciaRevisada || !podeOperacao(cfg, sessao.role, 'simultaneos');
        const conflitos = await listarConflitosAgenda(professorId, ids, candidatas, horaInicio, horaFim, verificarProfessor);
        const livres = candidatas.filter((dia) => !conflitos.some((item) => item.data === dia));
        if (body.acao === 'preverRecorrencia') {
            const descobertas = !acompanhamento && modalidade !== undefined && prePagos.length && livres.length
                ? await sql`WITH demanda AS (
                    SELECT date_trunc('month',dia)::date AS mes, count(*)::int * ${duracaoMinutos}::int AS minutos
                    FROM unnest(${livres}::date[]) AS dia GROUP BY 1
                )
                SELECT to_char(d.mes,'YYYY-MM') AS mes,
                    min(greatest(0,s.total::bigint * 100 - s.minutos_realizados - s.minutos_agendados))::int AS minutos
                FROM demanda d CROSS JOIN unnest(${prePagos}::int[]) AS aluno
                CROSS JOIN LATERAL r4_saldo_pacote_minutos(aluno,d.mes) s
                GROUP BY d.mes,d.minutos HAVING min(s.total::bigint * 100 - s.minutos_realizados - s.minutos_agendados) < d.minutos`
                : [];
            return NextResponse.json({ livres, conflitos, mesesSemCobertura: descobertas });
        }
        let datas = candidatas;
        if (recorrenciaRevisada) {
            const escolhidas: unknown = body.datas_confirmadas;
            if (!Array.isArray(escolhidas) || !escolhidas.length || !escolhidas.every((dia) => candidatas.includes(dia))) {
                return erro('Revise e selecione as datas disponíveis antes de agendar.', 400);
            }
            datas = [...new Set<string>(escolhidas)].sort();
        }
        if (conflitos.some((item) => datas.includes(item.data))) {
            return NextResponse.json({ error: descreverConflitos(conflitos), livres, conflitos }, { status: 409 });
        }

        if (body.acao === 'cotarAntecipado') {
            if (sessao.role === 'professor' || acompanhamento || !prePagos.length || modalidade !== 'antecipado') {
                return erro('Selecione os alunos cadastrados para cotar o pagamento antecipado.', 400);
            }
            const cotacao = await sql`SELECT * FROM r4_cotar_antecipado(${prePagos}::int[],${datas}::date[],${duracaoMinutos}::int)
                ORDER BY mes,nome,aluno`;
            return NextResponse.json({ cotacao });
        }
        const plano = modalidade === 'antecipado' ? validarPlanoAntecipado(body.pagamento_antecipado, prePagos) : [];
        if (!plano || modalidade === 'antecipado' && (acompanhamento || !ids.length ||
            plano.some(item => !datas.some(dia => dia.startsWith(item.mes))))) {
            return erro('Confira os lançamentos antecipados para os alunos e datas selecionados.', 400);
        }

        let alunoId = Number(body?.aluno_id || 0);
        let nomeAluno = '';
        let nomeResponsavel = '';
        let telefoneAluno = '';
        let colegioAluno = '';
        let serieAluno = '';

        if (body?.novo_aluno && body.novo_aluno.nome_aluno) {
            if (!acompanhamento && modalidade === 'pacote') {
                return NextResponse.json({
                    error: 'Autorize a modalidade de pagamento para o aluno sem pacote.',
                    revisarSaldoPacote: true,
                }, { status: 409 });
            }
            if (!podeOperacao(cfg, sessao.role, 'editarAlunos') || (sessao.role === 'atendimento' && !cfg.recepcaoCadastra)) {
                return erro('Seu perfil não pode cadastrar alunos.', 403);
            }
            nomeAluno = String(body.novo_aluno.nome_aluno).trim();
            nomeResponsavel = String(body.novo_aluno.responsavel_nome || '').trim();
            telefoneAluno = String(body.novo_aluno.telefone || '').trim();
            serieAluno = String(body.novo_aluno.serie || '').trim();
            if (!nomeAluno || !SERIES_ESCOLARES.includes(serieAluno)) return erro('Informe o aluno e selecione uma série cadastrada.', 400);
            const colegioId = Number(body.novo_aluno.colegio_id);
            const nomeNovo = String(body.novo_aluno.novo_colegio || body.novo_aluno.colegio_nome || '').trim().replace(/\s+/g, ' ');
            if (!idValido(colegioId) && (nomeNovo.length < 2 || nomeNovo.length > 180)) {
                return erro('Selecione um colégio ou informe o nome do novo colégio.', 400);
            }
            await garantirTabelasClientesEColegios();
            const [, linhas] = await sql.transaction([
                sql`SELECT pg_advisory_xact_lock(840431, hashtext(lower(${nomeNovo})))`,
                sql`WITH existente AS (
                    SELECT id, nome FROM colegios
                    WHERE (${idValido(colegioId)} AND id = ${idValido(colegioId) ? colegioId : null} AND aprovado)
                       OR (NOT ${idValido(colegioId)} AND lower(trim(nome)) = lower(${nomeNovo}))
                    ORDER BY aprovado DESC, id LIMIT 1
                ), criado AS (
                    INSERT INTO colegios (nome, aprovado)
                    SELECT ${nomeNovo}, true WHERE NOT ${idValido(colegioId)} AND NOT EXISTS (SELECT 1 FROM existente)
                    RETURNING id, nome
                ), colegio AS (SELECT * FROM existente UNION ALL SELECT * FROM criado)
                INSERT INTO alunos (nome_aluno, responsavel_nome, telefone, telefone_formatado, colegio_id, colegio_nome, serie, ativo)
                SELECT ${nomeAluno}, ${nomeResponsavel}, ${telefoneAluno.replace(/\D/g, '')}, ${telefoneAluno}, id, nome, ${serieAluno}, true
                FROM colegio RETURNING id, colegio_nome`,
            ]);
            if (!linhas[0]) return erro('Colégio indisponível. Atualize a lista e tente novamente.', 400);
            alunoId = Number(linhas[0].id);
            colegioAluno = String(linhas[0].colegio_nome);
        } else if (alunoId > 0) {
            const alunosDb = (await sql`
                SELECT
                    al.nome_aluno,
                    COALESCE(NULLIF(trim(r.nome), ''), al.responsavel_nome, '') AS responsavel_nome,
                    COALESCE(NULLIF(trim(r.telefone_formatado), ''), al.telefone_formatado, al.telefone, '') AS telefone,
                    COALESCE(al.colegio_nome, '') AS colegio_nome,
                    COALESCE(al.serie, '') AS serie
                FROM alunos al
                LEFT JOIN responsaveis r ON r.id = al.responsavel_id
                WHERE al.id = ${alunoId} AND coalesce(al.ativo,true)
                LIMIT 1
            `) as {
                nome_aluno: string;
                responsavel_nome: string;
                telefone: string;
                colegio_nome: string;
                serie: string;
            }[];

            if (!alunosDb[0]) return erro('Aluno não encontrado ou inativo.', 404);
            if (alunosDb[0]) {
                nomeAluno = alunosDb[0].nome_aluno;
                nomeResponsavel = alunosDb[0].responsavel_nome;
                telefoneAluno = alunosDb[0].telefone;
                colegioAluno = alunosDb[0].colegio_nome;
                serieAluno = alunosDb[0].serie;
            }
        }

        if (!alunoId && !nomeAluno) {
            return NextResponse.json(
                { error: 'Selecione ou cadastre um aluno.' },
                { status: 400 }
            );
        }

        const participantes = [{ id: alunoId, nome_aluno: nomeAluno, responsavel_nome: nomeResponsavel,
            telefone: telefoneAluno, colegio_nome: colegioAluno, serie: serieAluno }];
        if (extras.length) {
            const adicionais = await sql`
                SELECT al.id, al.nome_aluno, coalesce(r.nome, al.responsavel_nome, '') AS responsavel_nome,
                    coalesce(r.telefone_formatado, al.telefone_formatado, al.telefone, '') AS telefone,
                    coalesce(al.colegio_nome, '') AS colegio_nome, coalesce(al.serie, '') AS serie
                FROM alunos al LEFT JOIN responsaveis r ON r.id = al.responsavel_id
                WHERE al.id = ANY(${extras}::int[]) AND al.ativo
            ` as typeof participantes;
            const normalizar = (valor: string) => valor.trim().toLocaleLowerCase('pt-BR');
            if (!colegioAluno.trim() || !serieAluno.trim() || adicionais.length !== extras.length ||
                adicionais.some((aluno) => normalizar(aluno.colegio_nome) !== normalizar(colegioAluno) ||
                    normalizar(aluno.serie) !== normalizar(serieAluno))) {
                return erro('O grupo deve ter alunos ativos da mesma escola e série.', 400);
            }
            participantes.push(...adicionais);
        }

        await sql.transaction([
            sql`LOCK TABLE agendamentos IN SHARE ROW EXCLUSIVE MODE`,
            sql`LOCK TABLE r4_bloqueios_agenda IN SHARE MODE`,
            sql`SELECT r4_validar_datas_mapa(${professorId},${participantes.map((aluno) => aluno.id).filter(Boolean)}::int[],
                ${datas}::date[],${horaInicio}::time,${horaFim}::time,${verificarProfessor})`,
            ator(sessao),
            ...(modalidade === 'antecipado' ? [sql`SELECT r4_validar_antecipado(
                ${prePagos}::int[],${datas}::date[],${duracaoMinutos}::int,${JSON.stringify(plano)}::jsonb)`] : []),
            sql`SELECT set_config('r4.plano_antecipado', ${JSON.stringify(plano)}, true),
                set_config('r4.usar_pacote_mapa', ${body.usarPacoteMapa === true ? 'true' : 'false'}, true),
                set_config('r4.escolha_financeira_mapa', ${modalidade !== undefined ? 'true' : 'false'}, true),
                set_config('r4.modalidade_pagamento', ${modalidade ?? ''}, true),
                set_config('r4.aluno_reserva_mapa', ${String(principal)}, true),
                set_config('r4.reserva_sem_cobertura', ${sessao.role !== 'professor' &&
                (body.reservaSemCobertura === true || (body.usarPacoteMapa !== true && candidatas.length > 1))
                ? 'true' : 'false'}, true)`,
            ...datas.flatMap((dataSemana) => participantes.map((aluno) => sql`
                INSERT INTO agendamentos (
                    unidade_id,
                    professor_id,
                    aluno_id,
                    aluno_nome,
                    responsavel_nome,
                    aluno_telefone,
                    colegio_nome,
                    serie,
                    materia,
                    data,
                    hora_inicio,
                    hora_fim,
                    duracao_minutos,
                    observacoes,
                    status,
                    criado_por_nome, acompanhamento
                )
                VALUES (
                    ${unidadeId},
                    ${professorId},
                    ${aluno.id || null},
                    ${aluno.nome_aluno},
                    ${aluno.responsavel_nome},
                    ${aluno.telefone},
                    ${aluno.colegio_nome},
                    ${aluno.serie},
                    ${rotuloMateriaAula(materia, duracaoMinutos)},
                    ${dataSemana}::date,
                    ${horaInicio}::time,
                    ${horaFim}::time,
                    ${duracaoMinutos},
                    ${observacoes},
                    ${status},
                    ${sessao.nome}, ${acompanhamento}
                )
        `)),
        ]);

        after(() => despacharPushDeAgendamento(professorId));

        return NextResponse.json({ sucesso: true, datas });
    } catch (error) {
        if (error instanceof Error && error.message === 'R4_CONFLITO_MAPA') {
            const detalhe = (error as Error & { detail?: string }).detail;
            const conflitos: ConflitoMapa[] = detalhe ? JSON.parse(detalhe) : [];
            return NextResponse.json({ error: 'A disponibilidade mudou. Revise as datas novamente.', conflitos }, { status: 409 });
        }
        if (error instanceof Error && error.message === 'R4_SALDO_PACOTE_INSUFICIENTE') {
            const data = (error as Error & { detail?: string }).detail;
            const dia = data && dataISOValida(data) ? ' em ' + data.split('-').reverse().join('/') : '';
            return NextResponse.json({
                error: 'O saldo do pacote é insuficiente' + dia + '. Escolha a modalidade para as aulas sem cobertura.',
                revisarSaldoPacote: true,
            }, { status: 409 });
        }
        if (error instanceof Error && error.message === 'R4_ANTECIPADO_DIVERGENTE') {
            return NextResponse.json({ error: 'O saldo ou os valores mudaram. Revise o pagamento antecipado.', revisarSaldoPacote: true }, { status: 409 });
        }
        const financeiro = erroFinanceiro(error);
        if (financeiro) return financeiro;
        console.error('Erro ao criar agendamento:', error);
        return NextResponse.json(
            { error: 'Não foi possível criar o agendamento.' },
            { status: 500 }
        );
    }
}

function erroFinanceiro(falha: unknown) {
    if (!(falha instanceof Error)) return null;
    const mensagens: Record<string, string> = {
        R4_CREDITO_INSUFICIENTE: 'Saldo insuficiente. O atendimento pode autorizar a reserva sem cobertura.',
        R4_AULA_FECHADA: 'Esta aula está vinculada a um fechamento mensal. Confira a cobrança antes de alterar.',
        R4_COBERTURA_VINCULADA: 'Esta aula já tem crédito comprometido. Confira a cobertura na Recepção.',
        R4_AVULSA_PAGA: 'Uma aula avulsa paga mantém a duração e a competência registradas.',
        R4_MODELO_FIXADO: 'Esta aula pré-paga mantém o aluno e o modelo financeiro originais.',
    };
    return mensagens[falha.message] ? erro(mensagens[falha.message], 409) : null;
}

const MAX_ANEXO = 2 * 1024 * 1024;

function erro(error: string, status: number) {
    return NextResponse.json({ error }, { status });
}

function idValido(id: number) {
    return Number.isSafeInteger(id) && id > 0;
}

function dataISOValida(data: string) {
    const dia = new Date(data + 'T12:00:00Z');
    return /^\d{4}-\d{2}-\d{2}$/.test(data) && Number.isFinite(dia.getTime()) && dia.toISOString().slice(0, 10) === data;
}

async function professorVinculado(sessao: SessaoAdmin) {
    const [prof] = await sql`SELECT id, grupo_professor FROM professores WHERE id = ${sessao.professor_id}`;
    return prof as { id: number; grupo_professor?: string | null } | undefined;
}

async function alunoAtendidoPor(sessao: SessaoAdmin, aluno: number) {
    const [vinculo] = await sql`SELECT a.id FROM agendamentos a
        JOIN professores p ON p.id = a.professor_id JOIN professores v ON v.id = ${sessao.professor_id}
        WHERE a.aluno_id = ${aluno} AND a.excluido_em IS NULL AND a.status IN ('realizado', 'concluido')
            AND (v.id = p.id OR nullif(v.grupo_professor,'') = nullif(p.grupo_professor,''))
        LIMIT 1`;
    return Boolean(vinculo);
}

async function feedbackPermitido(sessao: SessaoAdmin, aula: Record<string, unknown>, prazo: number | null) {
    return sessao.role === 'professor' && !aula.excluido_em && !feedbackRegistrado(aula) &&
        professorDaAula(await professorVinculado(sessao), { id: Number(aula.professor_id), grupo_professor: String(aula.professor_grupo_professor || '') }) &&
        (prazo === null || obterAgoraBahia().dataISO <= adicionarDiasISO(String(aula.data_iso), prazo));
}

function feedbackRegistrado(aula: Record<string, unknown>) {
    return Boolean(String(aula.feedback_professor ?? '').trim()) || Number(aula.evolucao_versao ?? 0) > 0;
}

async function listarConflitosAgenda(professor: number, alunos: number[], datas: string[],
    inicio: string, fim: string, verificarProfessor: boolean, ignorar = 0) {
    return await sql`SELECT * FROM r4_conflitos_mapa(${professor},${alunos}::int[],
        ${datas}::date[],${inicio}::time,${fim}::time,${verificarProfessor},${ignorar}) ORDER BY data,motivo` as ConflitoMapa[];
}

function descreverConflitos(conflitos: ConflitoMapa[]) {
    return conflitos.map(({ motivo, data }) => motivo + ' em ' + data.split('-').reverse().join('/')).join(' · ');
}

async function buscarConflitoAgenda(...args: Parameters<typeof listarConflitosAgenda>) {
    const conflitos = await listarConflitosAgenda(...args);
    return conflitos.length ? descreverConflitos(conflitos) : null;
}

async function buscarAula(id: number, sessao: SessaoAdmin, outras = false) {
    const [aula] = await sql`
        SELECT a.*, to_char(a.data, 'YYYY-MM-DD') AS data_iso,
            to_char(coalesce(a.hora_inicio, a.horario), 'HH24:MI') AS inicio,
            to_char(a.hora_fim, 'HH24:MI') AS fim,
            ((a.data + coalesce(a.hora_inicio, a.horario)) AT TIME ZONE 'America/Bahia') > now() AS aula_futura,
            p.nome AS professor_nome, p.grupo_professor AS professor_grupo_professor, u.nome AS unidade_nome
        FROM agendamentos a
        LEFT JOIN professores p ON p.id = a.professor_id
        LEFT JOIN unidades u ON u.id = a.unidade_id
        WHERE a.id = ${id}
          AND (${sessao.role !== 'professor' || outras} OR EXISTS (
            SELECT 1 FROM professores vinculado
            WHERE vinculado.id = ${sessao.professor_id}
              AND (vinculado.id = p.id OR nullif(vinculado.grupo_professor, '') = nullif(p.grupo_professor, ''))
          ))
    `;
    return aula;
}

function ator(sessao: SessaoAdmin) {
    return sql`SELECT set_config('r4.ator_agenda', ${sessao.nome + ' · Conta ' + sessao.id}, true)`;
}

export async function GET(req: NextRequest) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return erro('Não autorizado.', 401);
    const pacoteAluno = req.nextUrl.searchParams.get('pacoteAluno');
    if (pacoteAluno !== null) {
        const id = Number(pacoteAluno);
        const mes = req.nextUrl.searchParams.get('mes');
        if (!idValido(id) || !mes || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)) return erro('Aluno ou competência inválidos.', 400);
        try {
            const cfg = await lerOperacaoR4();
            if (!podeOperacao(cfg, sessao.role, 'agenda') ||
                (!podeOperacao(cfg, sessao.role, 'todosAlunos') && !await alunoAtendidoPor(sessao, id))) {
                return erro('Aluno fora do seu acesso.', 403);
            }
            const saldo = (await buscarSaldosPacotes([id], mes + '-01')).get(id);
            if (!saldo) return erro('Aluno não encontrado.', 404);
            return NextResponse.json(saldo, { headers: { 'Cache-Control': 'private, no-store' } });
        } catch {
            return erro('Não foi possível consultar o saldo do pacote.', 503);
        }
    }
    const historicoAluno = req.nextUrl.searchParams.get('historicoAluno');
    if (historicoAluno !== null) {
        const id = Number(historicoAluno);
        if (!idValido(id)) return erro('Aluno inválido.', 400);
        try {
            const cfg = await lerOperacaoR4();
            if (!podeOperacao(cfg, sessao.role, 'agenda') ||
                (!podeOperacao(cfg, sessao.role, 'todosAlunos') && !await alunoAtendidoPor(sessao, id))) {
                return erro('Aluno fora do seu acesso.', 403);
            }
            await garantirHistoricoAgendamento();
            const aulas = await sql`
                SELECT a.id, to_char(a.data, 'YYYY-MM-DD') AS data, a.materia, p.nome AS professor
                FROM agendamentos a LEFT JOIN professores p ON p.id = a.professor_id
                WHERE a.aluno_id = ${id} AND a.excluido_em IS NULL
                  AND a.data <= ${obterAgoraBahia().dataISO}::date
                  AND a.status IN ('realizado','concluido')
                ORDER BY a.data DESC, coalesce(a.hora_inicio,a.horario) DESC, a.id DESC
                LIMIT 5
            `;
            return NextResponse.json({ aulas }, { headers: { 'Cache-Control': 'private, no-store' } });
        } catch (error) {
            console.error('Histórico no agendamento:', error);
            return erro('Não foi possível buscar as últimas aulas.', 500);
        }
    }
    if (req.nextUrl.searchParams.get('arquivo') === '1') {
        if (sessao.role === 'professor') return erro('Não autorizado.', 403);
        try {
            await garantirHistoricoAgendamento();
            const antesDe = Number(req.nextUrl.searchParams.get('antesDe')) || Number.MAX_SAFE_INTEGER;
            const aulas = await sql`
                SELECT a.id, coalesce(nullif(a.aluno_nome, ''), a.nome_aluno, 'Aluno') AS nome_aluno,
                    to_char(a.data, 'YYYY-MM-DD') AS data, a.materia, a.excluido_em
                FROM agendamentos a WHERE a.excluido_em IS NOT NULL AND a.id < ${antesDe}
                ORDER BY a.id DESC LIMIT 50
            `;
            return NextResponse.json({ aulas });
        } catch (error) {
            console.error('Arquivo da agenda:', error);
            return erro('Não foi possível carregar as aulas excluídas.', 500);
        }
    }
    const id = Number(req.nextUrl.searchParams.get('id'));
    const anexoId = Number(req.nextUrl.searchParams.get('anexo'));
    if (!idValido(id)) return erro('Agendamento inválido.', 400);

    try {
        await garantirColunasExtrasAgendamento();
        const cfg = await lerOperacaoR4();
        const aula = await buscarAula(id, sessao, podeOperacao(cfg, sessao.role, 'outrasAgendas'));
        if (!aula || (aula.excluido_em && sessao.role === 'professor')) return erro('Aula não encontrada.', 404);
        if (req.nextUrl.searchParams.has('anexo') && !idValido(anexoId)) return erro('Anexo inválido.', 400);
        if (idValido(anexoId)) {
            if (aula.excluido_em) return erro('Aula excluída.', 404);
            const [anexo] = await sql`
                SELECT nome, encode(conteudo, 'base64') AS dados FROM r4_agendamento_anexos
                WHERE id = ${anexoId} AND agendamento_id = ${id}
            `;
            if (!anexo) return erro('Anexo não encontrado.', 404);
            const nome = encodeURIComponent(anexo.nome).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16));
            return new Response(new Uint8Array(Buffer.from(anexo.dados, 'base64')), {
                headers: {
                    'Content-Type': 'application/octet-stream',
                    'Content-Disposition': `attachment; filename*=UTF-8''${nome}`,
                    'X-Content-Type-Options': 'nosniff',
                    'Cache-Control': 'no-store',
                },
            });
        }
        const professor = sessao.role === 'professor';
        const professorResponsavel = professor && professorDaAula(await professorVinculado(sessao),
            { id: aula.professor_id, grupo_professor: aula.professor_grupo_professor });
        const [evolucao, historicoAluno] = await Promise.all([
            professorResponsavel ? dadosEvolucao(id) : null,
            professorResponsavel && aula.aluno_id ? sql`
                SELECT a.id, to_char(a.data, 'YYYY-MM-DD') AS data, a.materia,
                    p.nome AS professor, a.feedback_professor AS evolucao
                FROM agendamentos a LEFT JOIN professores p ON p.id = a.professor_id
                WHERE a.aluno_id = ${aula.aluno_id} AND a.id <> ${id} AND a.excluido_em IS NULL
                  AND a.status IN ('realizado','concluido')
                ORDER BY a.data DESC, coalesce(a.hora_inicio,a.horario) DESC, a.id DESC LIMIT 8` : [],
        ]);
        const exibirContato = !professor || unidadeOnline(aula.unidade_nome);
        const podeLembrar = !professor && podeOperacao(cfg, sessao.role, 'agenda');
        const destino = podeLembrar && !aula.excluido_em ? await consultarDestinoLembrete(id) : null;
        const [historico, anexos, lembretes] = await Promise.all([
            professor ? [] : sql`
                SELECT id::text, acao, responsavel, campos, criado_em FROM r4_agendamento_historico
                WHERE agendamento_id = ${id}
                UNION ALL
                SELECT id::text,
                    'Lembrete ' || tipo || ' · ' || CASE estado
                        WHEN 'enviado_ao_crm' THEN 'Enviado ao CRM'
                        WHEN 'entregue' THEN 'Entregue'
                        WHEN 'erro' THEN coalesce(erro, 'Falha no envio')
                        WHEN 'obsoleto' THEN 'Aula alterada antes do envio'
                        ELSE 'Enviando ao CRM' END,
                    responsavel, ARRAY[]::text[], tentado_em
                FROM r4_lembretes_whatsapp WHERE agendamento_id = ${id}
                ORDER BY criado_em DESC, id DESC`,
            sql`SELECT id, nome, tamanho, criado_em FROM r4_agendamento_anexos
                WHERE agendamento_id = ${id} ORDER BY id DESC`,
            podeLembrar ? sql`SELECT estado, erro FROM r4_lembretes_whatsapp
                WHERE agendamento_id = ${id} AND versao = ${aula.versao_whatsapp} ORDER BY tentado_em DESC LIMIT 1` : [],
        ]);
        const registroOriginal = !professor && aula.criado_em && !historico.some((item) => item.acao === 'Agendamento criado')
            ? [{
                id: 'original', acao: 'Registro original do agendamento',
                responsavel: aula.criado_por_nome || 'Responsável não registrado',
                criado_em: aula.criado_em, campos: [],
            }] : [];
        return NextResponse.json({
            aula: {
                status: aula.status, aluno_id: aula.aluno_id, data: aula.data_iso,
                hora_inicio: aula.inicio, hora_fim: aula.fim, duracao_minutos: aula.duracao_minutos,
                materia: aula.materia, unidade_id: aula.unidade_id, unidade_nome: aula.unidade_nome,
                professor_id: aula.professor_id, professor_nome: aula.professor_nome,
                nome_aluno: aula.aluno_nome || aula.nome_aluno,
                serie_aluno: aula.serie || aula.serie_aluno,
                colegio_aluno: aula.colegio_nome || aula.colegio_aluno,
                nome_responsavel: exibirContato ? aula.responsavel_nome || aula.nome_responsavel : '',
                whatsapp_link_aula: exibirContato ? aula.whatsapp_link_aula : null,
                whatsapp_responsavel: exibirContato ? aula.aluno_telefone || aula.whatsapp_responsavel : '',
                observacoes: aula.observacoes, feedback_professor: aula.feedback_professor,
                excluido_em: aula.excluido_em,
            },
            historico: [...historico, ...registroOriginal], anexos, historicoAluno, evolucao,
            aulaIniciadaEm: aula.aula_iniciada_em,
            podeIniciar: professorResponsavel && ['agendado','confirmado','reservado','pendente'].includes(aula.status)
                && aula.data_iso === obterAgoraBahia().dataISO,
            lembrete: podeLembrar ? {
                destino, versao: String(aula.versao_whatsapp), ultimo: lembretes[0] ?? null,
                disponivel: aula.aula_futura && !aula.excluido_em,
            } : null,
            podeEditarFeedback: await feedbackPermitido(sessao, aula, cfg.prazoFeedback),
            podeEditarAgenda: podeOperacao(cfg, sessao.role, 'agenda') && !aula.excluido_em &&
                (sessao.role !== 'professor' || professorDaAula(await professorVinculado(sessao), { id: aula.professor_id, grupo_professor: aula.professor_grupo_professor })),
            podeAnexar: podeOperacao(cfg, sessao.role, 'anexos') && !aula.excluido_em &&
                (sessao.role !== 'professor' || professorDaAula(await professorVinculado(sessao), { id: aula.professor_id, grupo_professor: aula.professor_grupo_professor })),
        });
    } catch (error) {
        console.error('Detalhes do agendamento:', error);
        return erro('Não foi possível carregar o agendamento.', 500);
    }
}

export async function PATCH(req: NextRequest) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return erro('Não autorizado.', 401);
    try {
        const body = await req.json();
        const id = Number(body?.id);
        if (!body || typeof body !== 'object' || !idValido(id)) return erro('Agendamento inválido.', 400);
        if (body.acao === 'restaurar') {
            const cfg = await lerOperacaoR4();
            if (sessao.role === 'professor' || !podeOperacao(cfg, sessao.role, 'agenda')) return erro('Não autorizado.', 403);
            if (!cfg.status.agendado?.ativo) return erro('O status Agendado está desativado.', 409);
            await garantirColunasExtrasAgendamento();
            const verificarProfessor = !podeOperacao(cfg, sessao.role, 'simultaneos');
            const resultados = await sql.transaction([
                sql`LOCK TABLE agendamentos IN SHARE ROW EXCLUSIVE MODE`,
                sql`LOCK TABLE r4_bloqueios_agenda IN SHARE MODE`,
                ator(sessao),
                sql`
                    UPDATE agendamentos a SET excluido_em = NULL, status = 'agendado'
                    WHERE a.id = ${id} AND a.excluido_em IS NOT NULL
                      AND a.professor_id IS NOT NULL
                      AND coalesce(a.hora_inicio, a.horario) < a.hora_fim
                      AND NOT EXISTS (
                          SELECT 1 FROM r4_conflitos_mapa(a.professor_id,
                              array_remove(ARRAY[a.aluno_id]::int[], NULL), ARRAY[a.data]::date[],
                              coalesce(a.hora_inicio, a.horario), a.hora_fim, ${verificarProfessor}, a.id)
                      )
                    RETURNING id
                `,
            ]);
            return resultados[3].length ? NextResponse.json({ sucesso: true })
                : erro('A aula não está excluída, tem dados incompletos ou conflita com a agenda atual.', 409);
        }
        const topicos = body.evolucao_topicos;
        const estruturada = topicos !== undefined;
        if (estruturada) {
            if (!Array.isArray(topicos) || topicos.length !== TOPICOS_EVOLUCAO.length ||
                !topicos.every((topico) => typeof topico === 'string' && topico.trim())) {
                return erro('Preencha todos os tópicos da evolução.', 400);
            }
            body.feedback_professor = montarEvolucao(topicos);
        }
        if ('feedback_professor' in body) {
            if (sessao.role !== 'professor') return erro('Somente o professor responsável pode editar o feedback.', 403);
            if (typeof body.feedback_professor !== 'string' || body.feedback_professor.length > 10000) {
                return erro('O feedback deve ter até 10.000 caracteres.', 400);
            }
        }
        const cfg = await lerOperacaoR4();
        let status = body.status === 'concluido' ? 'realizado' : body.status;
        if (status !== undefined && !LISTA_STATUS_AULA_R4.some((item) => item.valor === status)) {
            return erro('Status inválido.', 400);
        }
        const camposAgenda = ['professor_id', 'unidade_id', 'aluno_id', 'data', 'hora_inicio', 'materia', 'duracao_minutos', 'observacoes'];
        const horarioLote = body.acao === 'horarioLote';
        const edicao = horarioLote || camposAgenda.some((campo) => campo in body);
        const horaValida = (hora: unknown) => typeof hora === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(hora);
        if (horarioLote && (
            (body.hora_inicio === undefined && body.hora_fim === undefined) ||
            (body.hora_inicio !== undefined && !horaValida(body.hora_inicio)) ||
            (body.hora_fim !== undefined && !horaValida(body.hora_fim))
        )) return erro('Informe pelo menos um horário válido.', 400);
        if (sessao.role === 'professor' &&
            status !== undefined && status !== 'realizado') return erro('Seu perfil não permite essa alteração.', 403);

        if (edicao && !podeOperacao(cfg, sessao.role, 'agenda')) {
            return erro('Seu perfil não pode gerenciar a agenda.', 403);
        }
        if (status && !cfg.status[status]?.ativo) return erro('Este status está desativado.', 400);
        await garantirColunasExtrasAgendamento();
        const aula = await buscarAula(id, sessao);
        if (!aula || aula.excluido_em) return erro('Aula não encontrada.', 404);
        if (body.acao === 'iniciarAula' || body.acao === 'reenviarEvolucao') {
            if (sessao.role !== 'professor' || !professorDaAula(await professorVinculado(sessao),
                { id: aula.professor_id, grupo_professor: aula.professor_grupo_professor })) return erro('Aula fora do seu acesso.', 403);
            if (body.acao === 'reenviarEvolucao') {
                await enviarEvolucao(id, sessao.id, Number(aula.evolucao_versao));
                return NextResponse.json({ sucesso: true, evolucao: await dadosEvolucao(id) });
            }
            const [, iniciadas] = await sql.transaction([ator(sessao), sql`
                WITH iniciadas AS (
                    UPDATE agendamentos SET aula_iniciada_em = now(), aula_iniciada_por = ${sessao.id}
                    WHERE id = ${id} AND professor_id = ${aula.professor_id} AND excluido_em IS NULL
                        AND aula_iniciada_em IS NULL AND status IN ('agendado','confirmado','reservado','pendente')
                        AND data = (now() AT TIME ZONE 'America/Bahia')::date
                    RETURNING id
                )
                INSERT INTO r4_agendamento_historico (agendamento_id, acao, responsavel)
                SELECT id, 'Aula iniciada', ${sessao.nome} FROM iniciadas RETURNING id`]);
            return iniciadas.length ? NextResponse.json({ sucesso: true }) : erro('Esta aula já começou ou está indisponível.', 409);
        }
        if ('feedback_professor' in body) {
            if (sessao.role === 'professor' && feedbackRegistrado(aula)) {
                return erro('Este feedback já foi registrado e não pode ser alterado.', 409);
            }
            if (!(await feedbackPermitido(sessao, aula, cfg.prazoFeedback))) return erro('O prazo para editar este feedback terminou.', 403);
            if (cfg.permissoes.professor.feedbackRealiza && body.feedback_professor.trim() &&
                ['confirmado', 'agendado', 'reservado', 'pendente'].includes(aula.status)) status = 'realizado';
        }

        const professor = Number(body.professor_id ?? aula.professor_id);
        const unidade = Number(body.unidade_id ?? aula.unidade_id);
        const alunoId = body.aluno_id === undefined ? null : Number(body.aluno_id);
        const materia = materiaBase(String(body.materia ?? aula.materia ?? ''));
        const data = String(body.data ?? aula.data_iso);
        const inicio = String(body.hora_inicio ?? aula.inicio);
        const duracaoOriginal = aula.fim && aula.inicio
            ? horaParaMinutos(aula.fim) - horaParaMinutos(aula.inicio) : 0;
        const duracao = horarioLote
            ? horaParaMinutos(String(body.hora_fim ?? aula.fim ?? '')) - horaParaMinutos(inicio)
            : Number(body.duracao_minutos ?? (duracaoOriginal > 0 ? duracaoOriginal : aula.duracao_minutos || 100));
        const fimMinutos = horaParaMinutos(inicio) + duracao;
        if (edicao) {
            const dataValida = new Date(data + 'T12:00:00Z');
            if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !Number.isFinite(dataValida.getTime()) ||
                dataValida.toISOString().slice(0, 10) !== data ||
                !/^([01]\d|2[0-3]):[0-5]\d$/.test(inicio) ||
                !Number.isInteger(duracao) || duracao < 10 || duracao > 300 || fimMinutos >= 1440 ||
                !materia || !idValido(professor) || !idValido(unidade) || (alunoId !== null && !idValido(alunoId))) {
                return erro('Confira aluno, unidade, professor, matéria, data e duração.', 400);
            }
            const [destino] = await sql`
                SELECT p.id, p.grupo_professor, p.materias FROM professores p JOIN unidades u ON u.id = ${unidade}
                WHERE p.id = ${professor} AND (p.unidade_id IN (u.id, u.unidade_presencial_id)
                    OR (p.id = ${aula.professor_id} AND u.id = ${aula.unidade_id}))
                AND ((p.ativo AND u.ativa) OR (p.id = ${aula.professor_id} AND u.id = ${aula.unidade_id}))
            `;
            if (!destino) return erro('Escolha um professor vinculado à unidade selecionada.', 400);
            if (sessao.role === 'professor' && !professorDaAula(await professorVinculado(sessao), { id: destino.id, grupo_professor: destino.grupo_professor })) return erro('Você só pode editar sua própria agenda.', 403);
            if (sessao.role !== 'admin' && cfg.bloquearRetroativo && data !== aula.data_iso && data < obterAgoraBahia().dataISO) {
                return erro('Agendamento retroativo bloqueado.', 403);
            }
            if (professor !== aula.professor_id || data !== aula.data_iso || inicio !== aula.inicio ||
                duracao !== duracaoOriginal || alunoId !== aula.aluno_id) {
                const conflito = await buscarConflitoAgenda(professor, (alunoId ?? aula.aluno_id) == null ? [] : [Number(alunoId ?? aula.aluno_id)], [data],
                    inicio, minutosParaHora(fimMinutos), !podeOperacao(cfg, sessao.role, 'simultaneos'), id);
                if (conflito) return erro(conflito, 409);
            }
            if ((professor !== aula.professor_id || materia !== materiaBase(aula.materia)) &&
                !materiasBase(destino.materias).includes(materia)) {
                return erro('Selecione uma matéria cadastrada para o professor de destino.', 400);
            }
        }
        if (alunoId !== null && !podeOperacao(cfg, sessao.role, 'todosAlunos') &&
            !await alunoAtendidoPor(sessao, alunoId)) return erro('Aluno fora do seu acesso.', 403);
        const aluno = alunoId === null ? null : (await sql`
            SELECT al.id, al.nome_aluno, al.serie, al.colegio_nome,
                coalesce(nullif(r.nome, ''), al.responsavel_nome, '') AS responsavel,
                coalesce(nullif(r.telefone_formatado, ''), nullif(al.telefone_formatado, ''), al.telefone, '') AS telefone
            FROM alunos al LEFT JOIN responsaveis r ON r.id = al.responsavel_id
            WHERE al.id = ${alunoId} AND al.ativo
        `)[0];
        if (alunoId !== null && !aluno) return erro('Aluno não encontrado.', 400);
        const statusDesmarcados = ['desmarcado_com_cobranca', 'desmarcado_sem_cobranca', 'cancelado'];
        const alterarCancelamento = status && status !== aula.status &&
            (statusDesmarcados.includes(status) || statusDesmarcados.includes(aula.status));
        if (alterarCancelamento && !podeOperacao(cfg, sessao.role, 'agenda')) {
            return erro('Seu perfil não pode registrar ou revisar o cancelamento.', 403);
        }
        const autor = alterarCancelamento
            ? sql`SELECT set_config('r4.ator_agenda', ${sessao.nome + ' · Atendimento · Conta ' + sessao.id}, true)`
            : ator(sessao);
        if (estruturada && (edicao || !['agendado','confirmado','realizado','concluido','reservado','pendente'].includes(aula.status))) {
            return erro('A evolução está indisponível para esta aula.', 409);
        }
        const novaEvolucao = estruturada && (aula.feedback_professor !== body.feedback_professor || Number(aula.evolucao_versao) === 0);
        const [, linhas] = await sql.transaction([autor, sql`
            WITH aulas AS (UPDATE agendamentos a SET
                unidade_id = CASE WHEN ${edicao} THEN ${unidade} ELSE a.unidade_id END,
                professor_id = CASE WHEN ${edicao} THEN ${professor} ELSE a.professor_id END,
                materia = CASE WHEN ${edicao} THEN ${rotuloMateriaAula(materia, duracao)} ELSE a.materia END,
                data = CASE WHEN ${edicao} THEN ${edicao ? data : null}::date ELSE a.data END,
                hora_inicio = CASE WHEN ${edicao} THEN ${edicao ? inicio : null}::time ELSE a.hora_inicio END,
                hora_fim = CASE WHEN ${edicao} THEN ${edicao ? minutosParaHora(fimMinutos) : null}::time ELSE a.hora_fim END,
                duracao_minutos = CASE WHEN ${edicao} THEN ${edicao ? duracao : null} ELSE a.duracao_minutos END,
                aluno_id = coalesce(${aluno?.id ?? null}, a.aluno_id),
                aluno_nome = coalesce(${aluno?.nome_aluno ?? null}, a.aluno_nome),
                serie = coalesce(${aluno ? aluno.serie || '' : null}, a.serie),
                colegio_nome = coalesce(${aluno ? aluno.colegio_nome || '' : null}, a.colegio_nome),
                responsavel_nome = coalesce(${aluno?.responsavel ?? null}, a.responsavel_nome),
                aluno_telefone = coalesce(${aluno?.telefone ?? null}, a.aluno_telefone),
                observacoes = coalesce(${typeof body.observacoes === 'string' ? body.observacoes.trim().slice(0, 10000) : null}, a.observacoes),
                feedback_professor = coalesce(${typeof body.feedback_professor === 'string' ? body.feedback_professor.trim().slice(0, 10000) : null}, a.feedback_professor),
                evolucao_versao = a.evolucao_versao + ${novaEvolucao ? 1 : 0},
                status = coalesce(${status ?? null}, a.status)
            WHERE a.id = ${id} AND a.excluido_em IS NULL AND a.professor_id IS NOT DISTINCT FROM ${aula.professor_id}
              AND (${!status} OR a.status IS NOT DISTINCT FROM ${aula.status})
              AND (${!horarioLote} OR (
                  to_char(coalesce(a.hora_inicio, a.horario), 'HH24:MI') IS NOT DISTINCT FROM ${aula.inicio}
                  AND to_char(a.hora_fim, 'HH24:MI') IS NOT DISTINCT FROM ${aula.fim}
              ))
              AND a.versao_whatsapp = ${aula.versao_whatsapp}
              AND (${!('feedback_professor' in body)} OR (
                  coalesce(a.feedback_professor, '') !~ '[^[:space:]]' AND coalesce(a.evolucao_versao, 0) = 0
              ))
              AND (${!estruturada} OR a.evolucao_versao = ${aula.evolucao_versao ?? 0})
            RETURNING a.id, a.status, a.evolucao_versao
            ), envio AS (
                INSERT INTO r4_evolucao_envios (id, agendamento_id, versao, estado)
                SELECT ${randomUUID()}::uuid, id, evolucao_versao, 'pendente' FROM aulas WHERE ${novaEvolucao}
            )
            SELECT status, evolucao_versao FROM aulas
        `]);
        if (!linhas.length) return erro('A aula foi alterada. Reabra e tente novamente.', 409);
        if (typeof body.feedback_professor === 'string' && body.feedback_professor.trim()) {
            after(() => despacharPushAluno(`feedback:${id}:`));
        }
        if (novaEvolucao) {
            await enviarEvolucao(id, sessao.id, Number(linhas[0].evolucao_versao)).catch(() => undefined);
        }
        return NextResponse.json({ sucesso: true, status: linhas[0].status });
    } catch (error) {
        const financeiro = erroFinanceiro(error);
        if (financeiro) return financeiro;
        console.error('Atualização do agendamento:', error);
        if (typeof error === 'object' && error && 'code' in error && error.code === '23514') {
            return erro('O banco recusou a alteração por uma restrição de dados. Confira a configuração da agenda.', 409);
        }
        return erro('Não foi possível salvar a alteração.', 500);
    }
}

export async function PUT(req: NextRequest) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return erro('Não autorizado.', 401);
    const id = Number(req.nextUrl.searchParams.get('id'));
    if (!idValido(id)) return erro('Agendamento inválido.', 400);
    if (Number(req.headers.get('content-length')) > MAX_ANEXO + 16384) return erro('Limite de 2 MB por anexo.', 413);
    try {
        const cfg = await lerOperacaoR4();
        if (!podeOperacao(cfg, sessao.role, 'anexos')) return erro('Seu perfil não pode anexar arquivos.', 403);
        await garantirColunasExtrasAgendamento();
        const aula = await buscarAula(id, sessao);
        if (!aula || aula.excluido_em) return erro('Aula não encontrada.', 404);
        const arquivo = (await req.formData()).get('arquivo');
        if (!(arquivo instanceof File) || !arquivo.size || arquivo.size > MAX_ANEXO) {
            return erro('Selecione um arquivo de até 2 MB.', 400);
        }
        const nome = arquivo.name.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 180) || 'material';
        const dados = Buffer.from(await arquivo.arrayBuffer()).toString('base64');
        await garantirColunasExtrasAgendamento();
        const [, linhas] = await sql.transaction([
            sql`SELECT id FROM agendamentos WHERE id = ${id} AND excluido_em IS NULL FOR UPDATE`,
            sql`WITH inserido AS (
                INSERT INTO r4_agendamento_anexos (agendamento_id, nome, tamanho, conteudo)
                SELECT id, ${nome}, ${arquivo.size}, decode(${dados}, 'base64')
                FROM agendamentos WHERE id = ${id} AND excluido_em IS NULL
                AND (SELECT count(*) FROM r4_agendamento_anexos WHERE agendamento_id = ${id}) < 10
                RETURNING agendamento_id
            )
            INSERT INTO r4_agendamento_historico (agendamento_id, acao, responsavel)
            SELECT agendamento_id, ${'Anexo adicionado: ' + nome}, ${sessao.nome} FROM inserido RETURNING id`,
        ]);
        return linhas.length ? NextResponse.json({ sucesso: true }) : erro('Aula indisponível ou limite de 10 anexos atingido.', 409);
    } catch (error) {
        console.error('Envio de anexo:', error);
        return erro('Não foi possível anexar o arquivo.', 500);
    }
}

export async function DELETE(req: NextRequest) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return erro('Não autorizado.', 401);
    const id = Number(req.nextUrl.searchParams.get('id'));
    const anexo = Number(req.nextUrl.searchParams.get('anexo'));
    if (!idValido(id)) return erro('Agendamento inválido.', 400);
    if (req.nextUrl.searchParams.has('anexo') && !idValido(anexo)) return erro('Anexo inválido.', 400);
    try {
        await garantirColunasExtrasAgendamento();
        const cfg = await lerOperacaoR4();
        if (idValido(anexo) ? !podeOperacao(cfg, sessao.role, 'anexos') :
            sessao.role === 'professor' || !podeOperacao(cfg, sessao.role, 'agenda')) return erro('Não autorizado.', 403);
        const aula = await buscarAula(id, sessao);
        if (!aula || aula.excluido_em) return erro('Aula não encontrada.', 404);
        if (idValido(anexo)) {
            const linhas = await sql`WITH removido AS (
                DELETE FROM r4_agendamento_anexos WHERE id = ${anexo} AND agendamento_id = ${id}
                    AND EXISTS (SELECT 1 FROM agendamentos WHERE id = ${id} AND excluido_em IS NULL)
                RETURNING agendamento_id, nome
            )
            INSERT INTO r4_agendamento_historico (agendamento_id, acao, responsavel)
            SELECT agendamento_id, 'Anexo removido: ' || nome, ${sessao.nome} FROM removido RETURNING id`;
            return linhas.length ? NextResponse.json({ sucesso: true }) : erro('Anexo não encontrado.', 404);
        }
        const [, linhas] = await sql.transaction([ator(sessao), sql`
            UPDATE agendamentos SET excluido_em = now(), status = 'cancelado'
            WHERE id = ${id} AND excluido_em IS NULL RETURNING id
        `]);
        if (!linhas.length) return erro('Aula não encontrada.', 404);
        return NextResponse.json({ sucesso: true });
    } catch (error) {
        const financeiro = erroFinanceiro(error);
        if (financeiro) return financeiro;
        console.error('Exclusão do agendamento:', error);
        return erro('Não foi possível concluir a exclusão.', 500);
    }
}
