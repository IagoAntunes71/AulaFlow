import { buscarSaldosPacotes } from '@/lib/pacotesSaldoDb';
import { obterAgoraBahia } from '@/lib/horarios-reforco';
import { NextRequest, NextResponse } from 'next/server';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import { garantirHistoricoAgendamento } from "@/lib/agendamento-historico";
import { garantirEstruturaContasResponsaveis } from '@/lib/cliente-auth';
import { formatarTelefone, gerarVariantesTelefone, normalizarTelefone } from '@/lib/cliente-helpers';
import { prepararCadastroAlunoR4 } from '@/lib/cadastro-aluno-r4';
import { garantirHistoricoAluno } from '@/lib/aluno-historico';
import { sql } from '@/lib/db';
import { lerOperacaoR4 } from '@/lib/operacao-r4-db';
import { podeOperacao } from '@/lib/operacao-r4';

const erro = (error: string, status: number) => NextResponse.json({ error }, { status });
const texto = (v: unknown, max = 180) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const idValido = (id: number) => Number.isSafeInteger(id) && id > 0;

function aulasDaInativacao(id: number) {
    return sql`SELECT a.id, a.modelo_cobranca = 'pos_pago' AND NOT coalesce(a.acompanhamento,false) AS pendencia
        FROM agendamentos a WHERE a.aluno_id = ${id} AND a.excluido_em IS NULL
        AND (a.data + coalesce(a.hora_inicio,a.horario)) > (now() AT TIME ZONE 'America/Bahia')
        AND coalesce(a.status,'confirmado') IN ('agendado','confirmado','reservado','pendente')
        AND NOT EXISTS (SELECT 1 FROM r4_recepcao_registros r WHERE r.agendamento_id=a.id AND r.entrada IN ('baixado','isento'))
        AND NOT EXISTS (SELECT 1 FROM r4_cobranca_aulas i JOIN r4_cobrancas c ON c.id=i.cobranca_id
            WHERE i.aula_id=a.id AND c.estado='pago')`;
}
function consolidarResponsavel(id: number) {
    return sql`WITH ficha AS MATERIALIZED (
        SELECT a.*, r.nome AS nome_conta
        FROM alunos a LEFT JOIN responsaveis r ON r.id = a.responsavel_id
        WHERE a.id = ${id} AND NOT a.responsavel_consolidado FOR UPDATE OF a
    ), primeiro AS MATERIALIZED (
        SELECT c.* FROM r4_contatos_aluno c JOIN ficha a ON a.id = c.aluno_id
        WHERE lower(trim(c.nome)) = lower(trim(coalesce(nullif(a.nome_conta,''), a.responsavel_nome,'')))
           OR a.responsavel_id IS NULL
        ORDER BY c.id LIMIT 1 FOR UPDATE OF c
    ), anterior AS (
        INSERT INTO r4_contatos_aluno (aluno_id,nome,telefone,parentesco,email,cpf,endereco,observacoes)
        SELECT a.id,a.responsavel_nome,coalesce(nullif(a.telefone,''),a.contato_importado,''),
            a.responsavel_parentesco,a.email,a.responsavel_cpf,a.endereco,a.responsavel_observacoes
        FROM ficha a JOIN primeiro p ON p.aluno_id=a.id
        WHERE a.responsavel_id IS NULL AND nullif(trim(a.responsavel_nome),'') IS NOT NULL
            AND lower(trim(a.responsavel_nome)) <> lower(trim(p.nome))
    ), incorporado AS (
        UPDATE alunos a SET responsavel_consolidado = true,
            responsavel_nome = coalesce(nullif(p.nome,''), a.responsavel_nome,''),
            contato_importado = coalesce(nullif(p.telefone,''),a.contato_importado,''),
            telefone = CASE WHEN a.responsavel_id IS NULL THEN coalesce(nullif(p.telefone,''),a.telefone,'') ELSE a.telefone END,
            email = coalesce(nullif(p.email,''), CASE WHEN nullif(trim(a.responsavel_nome),'') IS NULL OR lower(trim(a.responsavel_nome)) = lower(trim(p.nome)) OR a.responsavel_id IS NOT NULL THEN a.email END,''),
            responsavel_cpf = coalesce(nullif(p.cpf,''), CASE WHEN nullif(trim(a.responsavel_nome),'') IS NULL OR lower(trim(a.responsavel_nome)) = lower(trim(p.nome)) OR a.responsavel_id IS NOT NULL THEN a.responsavel_cpf END,''),
            responsavel_parentesco = coalesce(nullif(p.parentesco,''), CASE WHEN nullif(trim(a.responsavel_nome),'') IS NULL OR lower(trim(a.responsavel_nome)) = lower(trim(p.nome)) OR a.responsavel_id IS NOT NULL THEN a.responsavel_parentesco END,''),
            endereco = coalesce(nullif(p.endereco,''), CASE WHEN nullif(trim(a.responsavel_nome),'') IS NULL OR lower(trim(a.responsavel_nome)) = lower(trim(p.nome)) OR a.responsavel_id IS NOT NULL THEN a.endereco END,''),
            responsavel_observacoes = coalesce(p.observacoes,a.responsavel_observacoes)
        FROM primeiro p WHERE a.id = p.aluno_id RETURNING p.id
    ) DELETE FROM r4_contatos_aluno c USING incorporado i WHERE c.id = i.id`;
}
export async function GET(req: NextRequest) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return erro('Não autorizado.', 401);
    try {
        const cfg = await lerOperacaoR4();
        if (sessao.role === 'professor' || !podeOperacao(cfg, sessao.role, 'todosAlunos')) return erro('Sem acesso à ficha de alunos.', 403);
        await garantirEstruturaContasResponsaveis();
        await prepararCadastroAlunoR4();
        const fotos = req.nextUrl.searchParams.get('fotos');
        if (fotos !== null) {
            const ids = [...new Set(fotos.split(',').map(Number))];
            if (ids.length > 24 || !ids.every(idValido)) return erro('Lista de fotos inválida.', 400);
            const linhas = await sql`SELECT id, foto_ficha FROM alunos
                WHERE id = ANY(${ids}::int[]) AND nullif(foto_ficha,'') IS NOT NULL`;
            return NextResponse.json({ fotos: Object.fromEntries(linhas.map((linha) => [linha.id, linha.foto_ficha])) },
                { headers: { 'Cache-Control': 'private, no-store' } });
        }
        const id = Number(req.nextUrl.searchParams.get('id') || 0);
        if (!id) {
            if (req.nextUrl.searchParams.get('saldos') === '1') {
                const ids = await sql`SELECT id FROM alunos`;
                const saldos = await buscarSaldosPacotes(ids.map(a => Number(a.id)), obterAgoraBahia().dataISO);
                return NextResponse.json({ saldos: Object.fromEntries(saldos) });
            }
            await garantirHistoricoAgendamento();
            const alunos = await sql`WITH ultima_unidade AS (
                SELECT DISTINCT ON (ag.aluno_id) ag.aluno_id, u.nome
                FROM agendamentos ag JOIN unidades u ON u.id = ag.unidade_id
                WHERE ag.aluno_id IS NOT NULL AND ag.excluido_em IS NULL
                    AND coalesce(ag.status,'confirmado') NOT IN ('cancelado','desmarcado_com_cobranca','desmarcado_sem_cobranca')
                ORDER BY ag.aluno_id, ag.data DESC, ag.id DESC
            ) SELECT a.id, nullif(a.foto_ficha,'') IS NOT NULL AS tem_foto, unidade.nome AS unidade_nome, a.nome_aluno, a.colegio_nome, a.serie, a.cor_agenda, coalesce(a.ativo,true) AS ativo,
                a.responsavel_id, coalesce(r.nome,a.responsavel_nome,'') AS responsavel_nome,
                coalesce(nullif(r.telefone,''),nullif(a.telefone,''),a.contato_importado) AS telefone,
                coalesce(nullif(trim(r.pin_hash),''),nullif(trim(a.pin_hash),'')) IS NOT NULL AS tem_pin,
                to_char(a.nascimento,'YYYY-MM-DD') AS nascimento
                FROM alunos a LEFT JOIN responsaveis r ON r.id = a.responsavel_id
                LEFT JOIN ultima_unidade unidade ON unidade.aluno_id = a.id ORDER BY a.nome_aluno, a.id`;
            const podeEditar = podeOperacao(cfg, sessao.role, 'editarAlunos');
            const podeCriar = podeEditar && (sessao.role === 'admin' || cfg.recepcaoCadastra);
            const colegios = podeCriar ? await sql`SELECT nome FROM colegios WHERE aprovado ORDER BY nome, id` : [];
            const saldos = req.nextUrl.searchParams.get('semSaldos') === '1' ? null
                : await buscarSaldosPacotes(alunos.map(a => Number(a.id)), obterAgoraBahia().dataISO);
            return NextResponse.json({ alunos: saldos ? alunos.map(a => ({ ...a, saldoPacote: saldos.get(Number(a.id)) })) : alunos, podeEditar, podeCriar, colegios: colegios.map(c => String(c.nome)),
                podeAdministrar: sessao.role === 'admin' });
        }
        if (!idValido(id)) return erro('Aluno inválido.', 400);
        await consolidarResponsavel(id);
        const [aluno] = await sql`SELECT a.id, a.nome_aluno, a.colegio_nome, a.serie, coalesce(a.ativo,true) AS ativo,
            a.cor_agenda, a.unidade_preferencial_id, a.responsavel_cpf, a.responsavel_parentesco, (to_jsonb(a)->>'criado_em') AS cadastro, a.responsavel_id, to_char(a.nascimento,'YYYY-MM-DD') AS nascimento,
            a.sexo, a.cpf, a.email, a.endereco, a.responsavel_observacoes, a.foto_ficha, coalesce(r.nome,a.responsavel_nome,'') AS responsavel_nome,
            coalesce(nullif(r.telefone,''),nullif(a.telefone,''),a.contato_importado) AS telefone,
            coalesce(nullif(trim(r.pin_hash),''),nullif(trim(a.pin_hash),'')) IS NOT NULL AS tem_pin,
            coalesce(p.plano,'') AS plano, coalesce(p.orientacoes,'') AS orientacoes
            FROM alunos a LEFT JOIN responsaveis r ON r.id = a.responsavel_id
            LEFT JOIN r4_planos_alunos p ON p.aluno_id = a.id WHERE a.id = ${id}`;
        if (!aluno) return erro('Aluno não encontrado.', 404);
        if (req.nextUrl.searchParams.get('impacto') === '1') {
            if (sessao.role !== 'admin') return erro('Acesso restrito.', 403);
            const aulas = await aulasDaInativacao(id);
            return NextResponse.json({ aulas: aulas.length, pendencias: aulas.filter(a => a.pendencia).length },
                { headers: { 'Cache-Control': 'private, no-store' } });
        }
        const inicio = req.nextUrl.searchParams.get('inicio');
        const fim = req.nextUrl.searchParams.get('fim');
        const dia = (v: string | null) => v && /^20\d{2}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
        if ((inicio || fim) && (!dia(inicio) || !dia(fim) || Date.parse(fim!) < Date.parse(inicio!) ||
            (Date.parse(fim!) - Date.parse(inicio!)) / 86400000 > 366)) return erro('Informe um período válido de até um ano.', 400);
        const aulas = inicio && fim ? await sql`
            SELECT a.id, to_char(a.data,'YYYY-MM-DD') AS data, to_char(coalesce(a.hora_inicio,a.horario),'HH24:MI') AS inicio,
                to_char(a.hora_fim,'HH24:MI') AS fim, a.materia, a.status, a.feedback_professor AS feedback,
                p.nome AS professor, foto.foto_url AS professor_foto, u.nome AS unidade, a.observacoes
            FROM agendamentos a LEFT JOIN professores p ON p.id = a.professor_id LEFT JOIN unidades u ON u.id = a.unidade_id
            LEFT JOIN LATERAL (SELECT conta.foto_url FROM admins_sistema conta
                JOIN professores vinculo ON vinculo.id=conta.professor_id
                WHERE conta.ativo AND nullif(trim(conta.foto_url),'') IS NOT NULL
                AND (vinculo.id=p.id OR nullif(vinculo.grupo_professor,'')=nullif(p.grupo_professor,''))
                ORDER BY conta.id LIMIT 1) foto ON true
            WHERE a.aluno_id = ${id} AND a.excluido_em IS NULL AND a.data BETWEEN ${inicio}::date AND ${fim}::date
            ORDER BY a.data, coalesce(a.hora_inicio,a.horario), a.id` : [];
        const contatos = req.nextUrl.searchParams.get('contatos') === '1' ? await sql`
            SELECT id, nome, parentesco, telefone, email, cpf, observacoes, endereco FROM r4_contatos_aluno
            WHERE aluno_id = ${id} ORDER BY id` : [];
        let historico: Record<string, unknown>[] = [];
        if (req.nextUrl.searchParams.get('historico') === '1') {
            await garantirHistoricoAgendamento();
            await garantirHistoricoAluno();
            historico = await sql`SELECT * FROM (
                SELECT h.id, h.criado_em, h.acao, h.responsavel, h.campos, 'Agenda' AS categoria,
                    h.agendamento_id AS aula_id
                FROM r4_agendamento_historico h JOIN agendamentos a ON a.id = h.agendamento_id
                WHERE a.aluno_id = ${id}
                UNION ALL
                SELECT h.id, h.criado_em, h.acao, h.responsavel, h.campos, 'Aluno', NULL
                FROM r4_aluno_historico h WHERE h.aluno_id = ${id}
            ) eventos ORDER BY criado_em DESC, id DESC, categoria`;
        }
        const unidades = inicio && fim ? [] : await sql`SELECT id, nome FROM unidades ORDER BY nome`;
        const saldoPacote = inicio || fim ? undefined : (await buscarSaldosPacotes([id], obterAgoraBahia().dataISO)).get(id);
        return NextResponse.json({ aluno: { ...aluno, saldoPacote }, aulas, contatos, historico, unidades, podeEditarControle: podeOperacao(cfg, sessao.role, 'condutas') });
    } catch (e) {
        console.error('Ficha do aluno:', e);
        return erro('Não foi possível carregar os alunos.', 500);
    }
}


export async function POST(req: NextRequest) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return erro('Não autorizado.', 401);
    try {
        const cfg = await lerOperacaoR4();
        if (sessao.role === 'professor' || !podeOperacao(cfg,sessao.role,'todosAlunos') || !podeOperacao(cfg,sessao.role,'editarAlunos')) return erro('Sem permissão para alterar alunos.',403);
        await garantirEstruturaContasResponsaveis();
        await prepararCadastroAlunoR4();
        await garantirHistoricoAluno();
        const ator = sessao.nome + ' · Conta ' + sessao.id;
        const contextoAuditoria = sql`SELECT set_config('r4.ator_aluno', ${ator}, true)`;
        async function gravar(consulta: typeof contextoAuditoria) {
            const [, linhas] = await sql.transaction([
                contextoAuditoria,
                consulta,
            ]);
            return linhas;
        }
        const dados = await req.json();
        const id = Number(dados.id || 0);
        const acao = dados.acao;
        const nome = texto(dados.nome_aluno);
        const colegio = texto(dados.colegio_nome).replace(/\s+/g, ' ');
        const serie = texto(dados.serie);
        const telefone = normalizarTelefone(texto(dados.telefone, 30));
        const variantes = [10,11].includes(telefone.length) ? gerarVariantesTelefone(telefone) : [];
        const responsavel = texto(dados.responsavel_nome);

        if (acao === 'criar') {
            if (sessao.role === 'atendimento' && !cfg.recepcaoCadastra) return erro('Cadastro indisponível para a recepção.',403);
            if (nome.length < 2 || (dados.telefone && !variantes.length)) return erro('Confira nome e WhatsApp.',400);
            const foto: unknown = dados.foto_ficha;
            if (foto != null && (typeof foto !== 'string' || foto.length > 350000 ||
                !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(foto))) {
                return erro('Foto inválida ou muito grande.', 400);
            }
            const [aluno] = await gravar(sql`INSERT INTO alunos
                (nome_aluno, colegio_nome, colegio_id, serie, telefone, responsavel_nome, contato_importado, ativo, foto_ficha)
                VALUES (${nome}, ${colegio}, (SELECT id FROM colegios WHERE aprovado AND lower(nome) = lower(${colegio}) ORDER BY id LIMIT 1),
                    ${serie}, '', ${responsavel}, ${telefone}, true, ${foto ?? ''}) RETURNING id`);
            return NextResponse.json({ id: aluno.id });
        }
        if (!idValido(id)) return erro('Aluno inválido.',400);
        if (acao === 'perfil') {
            const cor = dados.cor_agenda;
            if (cor !== undefined && cor !== '' && (typeof cor !== 'string' || !/^#[0-9a-f]{6}$/i.test(cor))) {
                return erro('Selecione uma cor válida para a agenda.', 400);
            }
            const nascimento = texto(dados.nascimento, 10);
            if (nome.length < 2 || (nascimento && (!/^\d{4}-\d{2}-\d{2}$/.test(nascimento) || !Number.isFinite(Date.parse(nascimento)) ||
                new Date(nascimento).toISOString().slice(0,10) !== nascimento))) return erro('Confira nome e nascimento.',400);
            const foto = typeof dados.foto_ficha === 'string' ? dados.foto_ficha : null;
            if (foto && (foto.length > 350000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(foto))) return erro('Foto inválida ou muito grande.',400);
            const linhas = await gravar(sql`UPDATE alunos SET nome_aluno = ${nome}, colegio_nome = ${colegio}, serie = ${serie},
                colegio_id = CASE WHEN colegio_nome = ${colegio} THEN colegio_id ELSE
                    (SELECT id FROM colegios WHERE lower(nome) = lower(${colegio}) ORDER BY id LIMIT 1) END,
                cor_agenda = CASE WHEN ${cor !== undefined} THEN nullif(${cor ?? null}, '') ELSE cor_agenda END,
                unidade_preferencial_id = CASE WHEN ${dados.unidade_preferencial_id !== undefined} THEN (SELECT id FROM unidades WHERE id::text = ${texto(dados.unidade_preferencial_id, 20)}) ELSE unidade_preferencial_id END,
                foto_ficha = coalesce(${foto},foto_ficha), nascimento = nullif(${nascimento},'')::date, sexo = CASE WHEN ${dados.sexo !== undefined} THEN ${texto(dados.sexo, 30)} ELSE sexo END,
                cpf = CASE WHEN ${dados.cpf !== undefined} THEN ${texto(dados.cpf, 20)} ELSE cpf END
                WHERE id = ${id} RETURNING id`);
            return linhas.length ? NextResponse.json({ id }) : erro('Aluno não encontrado.',404);
        }
        if (acao === 'contatos') {
            if (dados.telefone && !variantes.length) return erro('Informe um WhatsApp válido com DDD.',400);
            const linhas = await gravar(sql`UPDATE alunos SET responsavel_consolidado = true, email = ${texto(dados.email,254)}, endereco = ${texto(dados.endereco,1000)},
                responsavel_observacoes = CASE WHEN ${dados.observacoes !== undefined} THEN ${texto(dados.observacoes,1000)} ELSE responsavel_observacoes END,
                responsavel_cpf = CASE WHEN ${dados.responsavel_cpf !== undefined} THEN ${texto(dados.responsavel_cpf,20)} ELSE responsavel_cpf END,
                responsavel_parentesco = CASE WHEN ${dados.responsavel_parentesco !== undefined} THEN ${texto(dados.responsavel_parentesco,80)} ELSE responsavel_parentesco END,
                contato_importado = CASE WHEN responsavel_id IS NULL THEN ${telefone} ELSE contato_importado END,
                telefone = CASE WHEN responsavel_id IS NULL THEN ${telefone} ELSE telefone END,
                responsavel_nome = CASE WHEN responsavel_id IS NULL THEN ${responsavel} ELSE responsavel_nome END
                WHERE id = ${id} RETURNING id`);
            return linhas.length ? NextResponse.json({ id }) : erro('Aluno não encontrado.',404);
        }
        if (acao === 'contato_extra') {
            const contato = Number(dados.contato_id || 0);
            const nomeContato = texto(dados.nome);
            if (nomeContato.length < 2 || (dados.telefone && !variantes.length)) return erro('Confira nome e telefone do contato.',400);
            const parentesco = texto(dados.parentesco,80);
            const email = texto(dados.email,254);
            const cpf = texto(dados.cpf,20);
            const observacoes = texto(dados.observacoes,1000);
            const linhas = idValido(contato) ? await gravar(sql`UPDATE r4_contatos_aluno SET nome = ${nomeContato},
                telefone = ${telefone}, parentesco = ${parentesco}, email = ${email}, cpf = ${cpf}, observacoes = ${observacoes}, endereco = ${texto(dados.endereco,1000)}
                WHERE id = ${contato} AND aluno_id = ${id} RETURNING id`) : await gravar(sql`
                INSERT INTO r4_contatos_aluno (aluno_id,nome,telefone,parentesco,email,cpf,observacoes,endereco)
                SELECT id,${nomeContato},${telefone},${parentesco},${email},${cpf},${observacoes},${texto(dados.endereco,1000)} FROM alunos WHERE id = ${id}
                RETURNING id`);
            return linhas.length ? NextResponse.json({ id }) : erro('Contato ou aluno não encontrado.',404);
        }
        if (acao === 'promover_contato' || acao === 'remover_principal') {
            const remover = acao === 'remover_principal';
            const contato = Number(dados.contato_id);
            if (dados.confirmado !== 'on' || (!remover && !idValido(contato))) return erro('Confirme a alteração.',400);
            const desvincular = sessao.role === 'admin' && dados.desvincular === 'on';
            await consolidarResponsavel(id);
            const linhas = await gravar(sql`WITH ficha AS MATERIALIZED (
                SELECT a.*, coalesce(r.nome,a.responsavel_nome,'') AS nome_anterior,
                    coalesce(nullif(r.telefone,''),nullif(a.telefone,''),a.contato_importado,'') AS telefone_anterior
                FROM alunos a LEFT JOIN responsaveis r ON r.id=a.responsavel_id
                WHERE a.id=${id} AND (a.responsavel_id IS NULL OR ${desvincular}) FOR UPDATE OF a
            ), escolhido AS MATERIALIZED (
                SELECT c.* FROM r4_contatos_aluno c JOIN ficha a ON a.id=c.aluno_id
                WHERE ${remover} OR c.id=${Number.isSafeInteger(contato) ? contato : 0}
                ORDER BY c.id LIMIT 1 FOR UPDATE OF c
            ), atualizado AS (
                UPDATE alunos a SET responsavel_consolidado=true, responsavel_id=NULL,
                    pin_hash=DEFAULT,
                    responsavel_nome=coalesce(c.nome,''), contato_importado=coalesce(c.telefone,''),
                    telefone=coalesce(c.telefone,''), telefone_formatado=coalesce(c.telefone,''),
                    email=coalesce(c.email,''), responsavel_cpf=coalesce(c.cpf,''),
                    responsavel_parentesco=coalesce(c.parentesco,''), endereco=coalesce(c.endereco,''),
                    responsavel_observacoes=coalesce(c.observacoes,'')
                FROM ficha f LEFT JOIN escolhido c ON c.aluno_id=f.id
                WHERE a.id=f.id AND (${remover} OR c.id IS NOT NULL) RETURNING a.id, c.id AS escolhido
            ), anterior AS (
                INSERT INTO r4_contatos_aluno (aluno_id,nome,telefone,parentesco,email,cpf,endereco,observacoes)
                SELECT f.id,f.nome_anterior,f.telefone_anterior,f.responsavel_parentesco,f.email,f.responsavel_cpf,f.endereco,f.responsavel_observacoes
                FROM ficha f JOIN atualizado a ON a.id=f.id WHERE NOT ${remover}
                    AND coalesce(nullif(f.nome_anterior,''),nullif(f.telefone_anterior,''),nullif(f.email,''),nullif(f.responsavel_cpf,''),nullif(f.endereco,'')) IS NOT NULL
            ), consumido AS (
                DELETE FROM r4_contatos_aluno c USING atualizado a WHERE c.id=a.escolhido
            ) SELECT id FROM atualizado`);
            return linhas.length ? NextResponse.json({ id }) : erro('Contato indisponível ou conta do Portal vinculada. A desvinculação exige confirmação de um administrador.',409);
        }
        if (acao === 'remover_contato') {
            if (dados.confirmado !== 'on' || !idValido(Number(dados.contato_id))) return erro('Confirme a remoção.',400);
            const linhas = await gravar(sql`DELETE FROM r4_contatos_aluno WHERE id = ${Number(dados.contato_id)} AND aluno_id = ${id} RETURNING id`);
            return linhas.length ? NextResponse.json({ id }) : erro('Contato não encontrado.',404);
        }
        if (acao === 'vincular') {
            if (sessao.role !== 'admin' || dados.confirmado !== 'on' || !variantes.length) return erro('Confirme o responsável e o WhatsApp.',400);
            const [, linhas] = await sql.transaction([
                sql`SELECT pg_advisory_xact_lock(840421), set_config('r4.ator_aluno', ${ator}, true)`,
                sql`WITH alvo AS (
                    SELECT id, responsavel_nome FROM alunos WHERE id = ${id} AND responsavel_id IS NULL FOR UPDATE
                ), existentes AS (
                    SELECT id, nome, telefone, telefone_formatado, conflito_migracao
                    FROM responsaveis WHERE telefone = ANY(${variantes}::text[])
                ), nova AS (
                    INSERT INTO responsaveis (nome, telefone, telefone_formatado)
                    SELECT responsavel_nome, ${telefone}, ${formatarTelefone(telefone)} FROM alvo
                    WHERE NOT EXISTS (SELECT 1 FROM existentes) AND nullif(trim(responsavel_nome),'') IS NOT NULL
                    RETURNING id, nome, telefone, telefone_formatado
                ), conta AS (
                    SELECT id, nome, telefone, telefone_formatado FROM existentes
                    WHERE NOT coalesce(conflito_migracao,false) AND (SELECT count(*) FROM existentes) = 1
                    UNION ALL SELECT id, nome, telefone, telefone_formatado FROM nova
                )
                UPDATE alunos a SET responsavel_id = conta.id, responsavel_nome = conta.nome,
                    telefone = conta.telefone, telefone_formatado = coalesce(conta.telefone_formatado,${formatarTelefone(telefone)})
                FROM alvo CROSS JOIN conta WHERE a.id = alvo.id
                    AND NOT EXISTS (SELECT 1 FROM alunos outro WHERE outro.responsavel_id = conta.id
                        AND outro.id <> a.id AND lower(trim(outro.nome_aluno)) = lower(trim(a.nome_aluno)))
                RETURNING a.id`,
            ]);
            return linhas.length ? NextResponse.json({ id }) : erro('Confira se o aluno já está nessa família, se a conta tem conflito ou se falta o nome do responsável.',409);
        }
        if (acao === 'situacao' && ['true','false'].includes(dados.ativo)) {
            if (sessao.role !== 'admin' || dados.confirmado !== 'on') return erro('Apenas administradores podem confirmar a alteração de situação.',403);
            if (dados.ativo === 'true') {
                const linhas = await gravar(sql`UPDATE alunos SET ativo = true WHERE id = ${id} RETURNING id`);
                return linhas.length ? NextResponse.json({ id }) : erro('Aluno não encontrado.', 404);
            }
            if (!Number.isSafeInteger(dados.aulas) || !Number.isSafeInteger(dados.pendencias)) {
                return erro('Confira a prévia de impacto antes de confirmar.', 400);
            }
            await garantirHistoricoAgendamento();
            // Keep preview validation and the agenda update in one transaction.
            const [, , [resultado]] = await sql.transaction([
                sql`LOCK TABLE agendamentos IN SHARE ROW EXCLUSIVE MODE`,
                sql`SELECT set_config('r4.ator_agenda', ${ator}, true), set_config('r4.ator_aluno', ${ator}, true)`,
                sql`WITH futuras AS MATERIALIZED (SELECT a.id, a.modelo_cobranca = 'pos_pago' AND NOT coalesce(a.acompanhamento,false) AS pendencia
        FROM agendamentos a WHERE a.aluno_id = ${id} AND a.excluido_em IS NULL
        AND (a.data + coalesce(a.hora_inicio,a.horario)) > (now() AT TIME ZONE 'America/Bahia')
        AND coalesce(a.status,'confirmado') IN ('agendado','confirmado','reservado','pendente')
        AND NOT EXISTS (SELECT 1 FROM r4_recepcao_registros r WHERE r.agendamento_id=a.id AND r.entrada IN ('baixado','isento'))
        AND NOT EXISTS (SELECT 1 FROM r4_cobranca_aulas i JOIN r4_cobrancas c ON c.id=i.cobranca_id
            WHERE i.aula_id=a.id AND c.estado='pago')), aluno AS (
                    UPDATE alunos SET ativo = false WHERE id = ${id} AND ativo IS DISTINCT FROM false
                    AND (SELECT count(*) FROM futuras) = ${dados.aulas}
                    AND (SELECT count(*) FROM futuras WHERE pendencia) = ${dados.pendencias}
                    RETURNING id
                ), removidas AS (
                    UPDATE agendamentos a SET excluido_em = now(), status = 'cancelado'
                    FROM futuras WHERE a.id = futuras.id AND EXISTS (SELECT 1 FROM aluno)
                    RETURNING a.id
                ) SELECT EXISTS (SELECT 1 FROM aluno) AS alterado, (SELECT count(*) FROM removidas)::int AS aulas`,
            ]);
            return resultado?.alterado ? NextResponse.json({ id, aulas: resultado.aulas }) :
                erro('A situação ou o impacto mudou. Feche a confirmação e confira novamente.', 409);
        }
        return erro('Ação inválida.',400);
    } catch (e) {
        if (e && typeof e === 'object' && 'code' in e && e.code === '23505') return erro('Este ID já pertence a outro aluno.',409);
        console.error('Salvar ficha do aluno:', e);
        return erro('Não foi possível salvar a ficha.',500);
    }
}







