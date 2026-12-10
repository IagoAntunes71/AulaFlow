import { NextRequest, NextResponse } from 'next/server';
import { lerOperacaoR4 } from '@/lib/operacao-r4-db';
import { podeOperacao } from '@/lib/operacao-r4';
import { materiaAposentada, materiaBase } from '@/lib/materia-aula';
import { sql } from '@/lib/db';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import { formatarTelefone, MapaMateriasSeries, SERIES_ESCOLARES } from '@/lib/cliente-helpers';

function telefoneDaFicha(raw: unknown): string | undefined {
    if (typeof raw !== 'string') return undefined;
    return formatarTelefone(raw).replace(/\D/g, '');
}

function telefoneValido(telefone: string | undefined) {
    return !telefone || /^\d{10,11}$/.test(telefone);
}

function normalizarMaterias(raw: unknown): string[] {
    if (Array.isArray(raw)) {
        return raw.map((m) => String(m).trim()).filter((m) => m && !materiaAposentada(m));
    }
    return String(raw || '')
        .split(',')
        .map((m) => m.trim())
        .filter((m) => m && !materiaAposentada(m));
}

function normalizarMateriasSeries(
    raw: unknown,
    materiasValidas: string[]
): MapaMateriasSeries {
    if (!raw || typeof raw !== 'object') return {};
    const entrada = raw as Record<string, unknown>;
    const resultado: MapaMateriasSeries = {};

    for (const mat of materiasValidas) {
        const chaveEntrada = Object.keys(entrada).find(
            (k) => k.trim().toLowerCase() === mat.toLowerCase()
        );
        if (!chaveEntrada) continue;

        const listaBruta = entrada[chaveEntrada];
        if (!Array.isArray(listaBruta)) continue;

        const seriesFiltradas = listaBruta
            .map((s) => String(s).trim())
            .filter((s) => SERIES_ESCOLARES.includes(s));

        if (seriesFiltradas.length > 0) {
            resultado[mat] = Array.from(new Set(seriesFiltradas));
        }
    }

    return resultado;
}

async function garantirColunasProfessor() {
    await sql`ALTER TABLE professores ADD COLUMN IF NOT EXISTS manha_ativo BOOLEAN DEFAULT false`;
    await sql`ALTER TABLE professores ADD COLUMN IF NOT EXISTS manha_inicio TIME`;
    await sql`ALTER TABLE professores ADD COLUMN IF NOT EXISTS manha_fim TIME`;
    await sql`ALTER TABLE professores ADD COLUMN IF NOT EXISTS materias_series JSONB DEFAULT '{}'::jsonb`;
}

function grupoDaFicha(id: number) {
    return sql`SELECT p.id FROM professores p JOIN professores referencia ON referencia.id = ${id}
        WHERE p.id = referencia.id OR nullif(trim(p.grupo_professor), '') = nullif(trim(referencia.grupo_professor), '')
        OR (nullif(trim(p.grupo_professor), '') IS NULL AND nullif(trim(referencia.grupo_professor), '') IS NULL
            AND lower(trim(p.nome)) = lower(trim(referencia.nome)))`;
}

const aulasFuturas = sql`excluido_em IS NULL
    AND coalesce(status,'confirmado') IN ('agendado','confirmado','pendente','reservado')
    AND data + coalesce(hora_inicio, horario) >= (now() AT TIME ZONE 'America/Bahia')`;

export async function GET(req: NextRequest) {
    const sessao = await lerSessaoAdmin();
    const admin = sessao?.role === 'admin';
    const atendimento = sessao?.role === 'atendimento' && podeOperacao(await lerOperacaoR4(), 'atendimento', 'agenda');
    if (!admin && !atendimento) return NextResponse.json({ error: 'Acesso restrito.' }, { status: 403 });
    const id = Number(req.nextUrl.searchParams.get('id'));
    if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: 'Professor inválido.' }, { status: 400 });
    const grupo = grupoDaFicha(id);
    if (!admin) {
        const [ficha] = await sql`SELECT
            coalesce(p.unidades_portal_r4, (SELECT array_agg(unidade_id) FROM professores WHERE id IN (${grupo}) AND portal_disponivel)) AS portal
            FROM professores p WHERE id = ${id}`;
        return ficha ? NextResponse.json({ ...ficha, perfil: {}, repasses: {}, futuras: 0 }, { headers: { 'Cache-Control': 'private, no-store' } })
            : NextResponse.json({ error: 'Professor indisponível.' }, { status: 404 });
    }
    const [ficha] = await sql`
        SELECT p.ficha_r4 AS perfil, p.repasses_r4 AS repasses,
            coalesce(p.unidades_portal_r4, (SELECT array_agg(unidade_id) FROM professores WHERE id IN (${grupo}) AND portal_disponivel)) AS portal,
            (SELECT count(*)::int FROM agendamentos WHERE professor_id IN (${grupo}) AND ${aulasFuturas}) AS futuras,
            conta.email, coalesce(p.ficha_r4->>'telefone', conta.telefone) AS telefone, conta.cpf, conta.data_nascimento, conta.foto_url, (conta.ativo AND conta.senha_hash <> '') AS acesso
        FROM professores p LEFT JOIN LATERAL (
            SELECT email, telefone, cpf, data_nascimento::text, foto_url, ativo, senha_hash FROM admins_sistema
            WHERE role = 'professor' AND professor_id IN (${grupo}) ORDER BY ativo DESC NULLS LAST, id LIMIT 1
        ) conta ON true WHERE p.id = ${id}`;
    return ficha ? NextResponse.json(ficha, { headers: { 'Cache-Control': 'private, no-store' } })
        : NextResponse.json({ error: 'Professor indisponível.' }, { status: 404 });
}

export async function POST(req: NextRequest) {
    const sessao = await lerSessaoAdmin();
    if (sessao?.role !== 'admin') {
        return NextResponse.json({ error: 'Não autorizado.' }, { status: sessao ? 403 : 401 });
    }

    try {
        await garantirColunasProfessor();
        const body = await req.json();
        const nome = String(body?.nome || '').trim();
        const grupoProfessor = crypto.randomUUID();

        const unidadesIds: number[] = Array.isArray(body?.unidades_ids)
            ? Array.from(new Set(body.unidades_ids.map(Number).filter((id: number) => Number.isSafeInteger(id) && id > 0)))
            : Number(body?.unidade_id || 0) > 0
                ? [Number(body.unidade_id)]
                : [];

        const materias = normalizarMaterias(body?.materias);
        const materiasSeries = normalizarMateriasSeries(
            body?.materias_series,
            materias
        );
        const manhaAtivo = Boolean(body?.manha_ativo);
        const manhaInicio = String(body?.manha_inicio || '08:00').trim();
        const manhaFim = String(body?.manha_fim || '11:20').trim();
        const horaInicio = String(body?.hora_inicio || '14:10').trim();
        const horaFim = String(body?.hora_fim || '20:50').trim();

        if (!nome || unidadesIds.length === 0 || materias.length === 0) {
            return NextResponse.json(
                { error: 'Preencha nome, unidade e pelo menos uma matéria.' },
                { status: 400 }
            );
        }

        const telefone = telefoneDaFicha(body?.perfil?.telefone);
        if (!telefoneValido(telefone)) {
            return NextResponse.json({ error: 'Informe um telefone com DDD e 10 ou 11 dígitos.' }, { status: 400 });
        }

        for (const uid of unidadesIds) {
            await sql`
                INSERT INTO professores (
                    nome,
                    grupo_professor,
                    unidade_id,
                    materias,
                    materias_series,
                    manha_ativo,
                    manha_inicio,
                    manha_fim,
                    hora_inicio,
                    hora_fim,
                    ativo, ficha_r4
                )
                VALUES (
                    ${nome},
                    ${grupoProfessor},
                    ${uid},
                    ${materias},
                    ${JSON.stringify(materiasSeries)}::jsonb,
                    ${manhaAtivo},
                    ${manhaAtivo ? manhaInicio : null}::time,
                    ${manhaAtivo ? manhaFim : null}::time,
                    ${horaInicio}::time,
                    ${horaFim}::time,
                    true, ${JSON.stringify({ telefone })}::jsonb
                )
            `;
        }

        return NextResponse.json({ sucesso: true }, { status: 201 });
    } catch (error) {
        console.error('Erro ao cadastrar professor:', error);
        return NextResponse.json(
            { error: 'Falha ao cadastrar professor.' },
            { status: 500 }
        );
    }
}

export async function PATCH(req: NextRequest) {
    const sessao = await lerSessaoAdmin();
    if (!sessao || sessao.role === 'professor') {
        return NextResponse.json({ error: 'Não autorizado.' }, { status: sessao ? 403 : 401 });
    }

    try {
        await garantirColunasProfessor();
        let body = await req.json();
        const somenteUnidades = sessao.role === 'atendimento';
        if (somenteUnidades && (body?.acao !== 'unidadesMapa' || !podeOperacao(await lerOperacaoR4(), 'atendimento', 'agenda'))) {
            return NextResponse.json({ error: 'Acesso restrito.' }, { status: 403 });
        }
        const id = Number(body?.id || 0);

        if (!id) {
            return NextResponse.json(
                { error: 'ID do professor inválido.' },
                { status: 400 }
            );
        }

        const refRows = (await sql`
            SELECT id, nome, grupo_professor, ativo, materias
            FROM professores
            WHERE id = ${id}
        `) as { id: number; nome: string; grupo_professor: string | null; ativo: boolean; materias: string[] }[];

        if (refRows.length === 0) {
            return NextResponse.json(
                { error: 'Professor não encontrado.' },
                { status: 404 }
            );
        }

        const ref = refRows[0];
        if (somenteUnidades) {
            const [atual] = await sql`SELECT nome, materias, materias_series, manha_ativo,
                to_char(manha_inicio, 'HH24:MI') AS manha_inicio, to_char(manha_fim, 'HH24:MI') AS manha_fim,
                to_char(hora_inicio, 'HH24:MI') AS hora_inicio, to_char(hora_fim, 'HH24:MI') AS hora_fim
                FROM professores p WHERE id = ${id}`;
            if (!atual) return NextResponse.json({ error: 'Professor indisponível.' }, { status: 404 });
            const unidadesIds = Array.isArray(body.unidades_ids) ? body.unidades_ids : [];
            body = { ...atual, unidades_ids: unidadesIds };
        }

        if (body.acao === 'configurarPortal') {
            if (!Array.isArray(body.portal_ids) || body.portal_ids.some((uid: unknown) =>
                typeof uid !== 'number' || !Number.isSafeInteger(uid) || uid < 1)) {
                return NextResponse.json({ error: 'Confira as unidades do Portal do Aluno.' }, { status: 400 });
            }
            const portal = [...new Set<number>(body.portal_ids)];
            const ativas = await sql`SELECT id FROM unidades WHERE ativa AND id = ANY(${portal}::int[])`;
            if (ativas.length !== portal.length) {
                return NextResponse.json({ error: 'Selecione apenas unidades ativas.' }, { status: 400 });
            }
            const grupo = grupoDaFicha(id);
            const [atual] = await sql`SELECT materias FROM professores WHERE id = ${id}`;
            const series = normalizarMateriasSeries(body.materias_series, normalizarMaterias(atual?.materias));
            await sql`UPDATE professores SET unidades_portal_r4 = ${portal}::int[],
                portal_disponivel = unidade_id = ANY(${portal}::int[]),
                materias_series = ${JSON.stringify(series)}::jsonb,
                manha_ativo = ${Boolean(body.manha_ativo)},
                manha_inicio = ${body.manha_ativo ? String(body.manha_inicio || '08:00') : null}::time,
                manha_fim = ${body.manha_ativo ? String(body.manha_fim || '11:20') : null}::time,
                hora_inicio = ${String(body.hora_inicio || '14:10')}::time,
                hora_fim = ${String(body.hora_fim || '20:50')}::time
                WHERE id IN (${grupo})`;
            return NextResponse.json({ sucesso: true });
        }

        if (body.acao === 'situacaoFicha') {
            if (typeof body.ativo !== 'boolean' || (!body.ativo && body.confirmar !== true)) {
                return NextResponse.json({ error: 'Confirme a inativação.' }, { status: 400 });
            }
            const grupo = grupoDaFicha(id);
            await sql.transaction([
                sql`SELECT set_config('r4.ator_agenda', ${sessao.nome}, true)`,
                sql`UPDATE professores SET ativo = ${body.ativo} WHERE id IN (${grupo})`,
                ...(body.ativo ? [] : [sql`UPDATE agendamentos SET excluido_em = now(), status = 'cancelado'
                    WHERE professor_id IN (${grupo}) AND ${aulasFuturas}`]),
            ]);
            return NextResponse.json({ sucesso: true });
        }

        if (body.acao === 'valorSessao') {
            const materia = materiaBase(String(body.materia ?? '')).toLowerCase();
            const modalidade = String(body.modalidade);
            const valor = body.centavos;
            if (!['100','100 X','50','50 X'].includes(modalidade) ||
                (valor !== null && (!Number.isInteger(valor) || valor < 0 || valor > 10000000))) {
                return NextResponse.json({ error: 'Confira o valor da sessão.' }, { status: 400 });
            }
            const grupo = grupoDaFicha(id);
            const vinculados = await sql`SELECT materias FROM professores WHERE id IN (${grupo})`;
            if (!materia || !vinculados.some((p) => normalizarMaterias(p.materias)
                .some((m) => materiaBase(m).toLowerCase() === materia))) {
                return NextResponse.json({ error: 'Matéria não habilitada.' }, { status: 400 });
            }
            await sql`UPDATE professores SET repasses_r4 = jsonb_set(repasses_r4, ARRAY[${materia}]::text[],
                CASE WHEN ${valor === null} THEN coalesce(repasses_r4 -> ${materia}::text, '{}'::jsonb) - ${modalidade}::text
                    ELSE coalesce(repasses_r4 -> ${materia}::text, '{}'::jsonb) ||
                        jsonb_build_object(${modalidade}::text, ${valor}::int) END)
                WHERE id IN (${grupo})`;
            return NextResponse.json({ sucesso: true });
        }


        if (
            typeof body?.ativo === 'boolean' &&
            body?.nome === undefined &&
            body?.materias === undefined
        ) {
            const grupo = ref.grupo_professor?.trim() ? ref.grupo_professor : null;
            const alterados = await sql`
                UPDATE professores SET ativo = ${body.ativo}
                WHERE id = ${ref.id}
                    OR (${grupo}::text IS NOT NULL AND grupo_professor::text = ${grupo}::text)
                    OR (${grupo}::text IS NULL AND nullif(trim(grupo_professor::text), '') IS NULL
                        AND lower(trim(nome)) = lower(trim(${ref.nome})))
                RETURNING id
            `;
            if (!alterados.length) {
                return NextResponse.json({ error: 'Professor não encontrado.' }, { status: 404 });
            }
            return NextResponse.json({ sucesso: true });
        }

        const nome = String(body?.nome || '').trim();
        const grupoProfessor = ref.grupo_professor || crypto.randomUUID();

        const unidadesIds: number[] = Array.isArray(body?.unidades_ids)
            ? Array.from(new Set(body.unidades_ids.map(Number).filter((id: number) => Number.isSafeInteger(id) && id > 0)))
            : Number(body?.unidade_id || 0) > 0
                ? [Number(body.unidade_id)]
                : [];

        const materias = normalizarMaterias(body?.materias);
        const materiasSeries = normalizarMateriasSeries(
            body?.materias_series,
            materias
        );
        const manhaAtivo = Boolean(body?.manha_ativo);
        const manhaInicio = String(body?.manha_inicio || '08:00').trim();
        const manhaFim = String(body?.manha_fim || '11:20').trim();
        const horaInicio = String(body?.hora_inicio || '14:10').trim();
        const horaFim = String(body?.hora_fim || '20:50').trim();

        if (!nome || unidadesIds.length === 0 || (materias.length === 0 && normalizarMaterias(ref.materias).length > 0)) {
            return NextResponse.json(
                { error: 'Informe nome, unidade e ao menos uma matéria.' },
                { status: 400 }
            );
        }

        const grupoRows = (
            ref.grupo_professor
                ? await sql`
                    SELECT id, unidade_id
                    FROM professores
                    WHERE grupo_professor = ${ref.grupo_professor}
                       OR id = ${id}
                    ORDER BY id ASC
                `
                : await sql`
                    SELECT id, unidade_id
                    FROM professores
                    WHERE lower(trim(nome)) = lower(trim(${ref.nome}))
                       OR id = ${id}
                    ORDER BY id ASC
                `
        ) as { id: number; unidade_id: number }[];

        const mantidosPorUnidade = new Map<number, number>();
        const sobrasIds: number[] = [];

        for (const r of grupoRows) {
            if (
                unidadesIds.includes(r.unidade_id) &&
                !mantidosPorUnidade.has(r.unidade_id)
            ) {
                mantidosPorUnidade.set(r.unidade_id, r.id);
            } else {
                sobrasIds.push(r.id);
            }
        }

        const [configuracao] = await sql`SELECT ficha_r4, repasses_r4, unidades_portal_r4 FROM professores WHERE id = ${id}`;
        const telefone = telefoneDaFicha(body?.perfil?.telefone);
        if (!telefoneValido(telefone)) {
            return NextResponse.json({ error: 'Informe um telefone com DDD e 10 ou 11 dígitos.' }, { status: 400 });
        }
        const perfil = body.perfil && typeof body.perfil === 'object' ? {
            ...configuracao.ficha_r4,
            ...(telefone !== undefined ? { telefone } : {}),
            cpf: String(body.perfil.cpf ?? '').replace(/\D/g, '').slice(0, 11),
            nascimento: String(body.perfil.nascimento ?? '').slice(0, 10),
            endereco: String(body.perfil.endereco ?? '').trim().slice(0, 500),
            foto: /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(String(body.perfil.foto ?? ''))
                && String(body.perfil.foto).length < 750000 ? String(body.perfil.foto) : '',
        } : configuracao.ficha_r4;
        const email = typeof body.perfil?.email === 'string' ? body.perfil.email.trim().toLowerCase() : undefined;
        if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
            return NextResponse.json({ error: 'Informe um e-mail válido.' }, { status: 400 });
        }
        const acessos = email !== undefined ? await sql`SELECT id, email FROM admins_sistema
            WHERE role = 'professor' AND professor_id IN (${grupoDaFicha(id)})
            ORDER BY ativo DESC NULLS LAST, id` : [];
        const acesso = acessos[0];
        if (email === '' && acesso) {
            return NextResponse.json({ error: 'Informe o e-mail usado no acesso do professor.' }, { status: 400 });
        }
        if (email) {
            const [duplicado] = await sql`SELECT id FROM admins_sistema
                WHERE lower(trim(email)) = ${email} AND id IS DISTINCT FROM ${acesso?.id ?? null} LIMIT 1`;
            if (duplicado) return NextResponse.json({ error: 'Este e-mail já está em uso.' }, { status: 409 });
        }
        const unidadesPortal = configuracao.unidades_portal_r4 as number[] | null;
        const operacoes = [];

        const primeiroMantidoId = Array.from(mantidosPorUnidade.values())[0];
        const idSobrevivente = primeiroMantidoId || sobrasIds[0] || id;

        const idsParaExcluir = sobrasIds.filter((rowId) => rowId !== idSobrevivente);
        if (idsParaExcluir.length > 0) {
            operacoes.push(sql`
                UPDATE agendamentos
                SET professor_id = ${idSobrevivente}
                WHERE professor_id = ANY(${idsParaExcluir}::int[])
            `);
            operacoes.push(sql`
                DELETE FROM r4_bloqueios_agenda
                WHERE professor_id = ANY(${idsParaExcluir}::int[])
            `);
            operacoes.push(sql`UPDATE admins_sistema SET professor_id = ${idSobrevivente}
                WHERE professor_id = ANY(${idsParaExcluir}::int[]) AND role = 'professor'`);
            operacoes.push(sql`
                DELETE FROM professores
                WHERE id = ANY(${idsParaExcluir}::int[])
            `);
        }

        const unidadesFaltantes = unidadesIds.filter(
            (uid) => !mantidosPorUnidade.has(uid)
        );

        if (!primeiroMantidoId && unidadesFaltantes.length > 0) {
            const primeiraNovaUnidade = unidadesFaltantes.shift()!;
            operacoes.push(sql`
                UPDATE professores
                SET unidade_id = ${primeiraNovaUnidade}
                WHERE id = ${idSobrevivente}
            `);
        }

        // Atualiza dados gerais em todos os registros mantidos
        const idsMantidosFinais = [
            ...Array.from(mantidosPorUnidade.values()),
            ...(primeiroMantidoId ? [] : [idSobrevivente]),
        ];

        operacoes.push(sql`
            UPDATE professores
            SET
                nome = ${nome},
                grupo_professor = ${grupoProfessor},
                materias = ${materias},
                materias_series = ${JSON.stringify(materiasSeries)}::jsonb,
                manha_ativo = ${manhaAtivo},
                manha_inicio = ${manhaAtivo ? manhaInicio : null}::time,
                manha_fim = ${manhaAtivo ? manhaFim : null}::time,
                hora_inicio = ${horaInicio}::time,
                hora_fim = ${horaFim}::time,
                ficha_r4 = ${JSON.stringify(perfil)}::jsonb,
                portal_disponivel = CASE WHEN unidades_portal_r4 IS NULL THEN portal_disponivel ELSE unidade_id = ANY(unidades_portal_r4) END
            WHERE id = ANY(${idsMantidosFinais}::int[])
        `);

        // Insere eventuais unidades novas
        for (const novaUnidadeId of unidadesFaltantes) {
            operacoes.push(sql`
                INSERT INTO professores (
                    nome,
                    grupo_professor,
                    unidade_id,
                    materias,
                    materias_series,
                    manha_ativo,
                    manha_inicio,
                    manha_fim,
                    hora_inicio,
                    hora_fim,
                    ativo, ficha_r4, repasses_r4, portal_disponivel, unidades_portal_r4
                )
                VALUES (
                    ${nome},
                    ${grupoProfessor},
                    ${novaUnidadeId},
                    ${materias},
                    ${JSON.stringify(materiasSeries)}::jsonb,
                    ${manhaAtivo},
                    ${manhaAtivo ? manhaInicio : null}::time,
                    ${manhaAtivo ? manhaFim : null}::time,
                    ${horaInicio}::time,
                    ${horaFim}::time,
                    ${ref.ativo}, ${JSON.stringify(perfil)}::jsonb,
                    ${JSON.stringify(configuracao.repasses_r4)}::jsonb, ${unidadesPortal === null || unidadesPortal.includes(novaUnidadeId)}, ${unidadesPortal}::int[]
                )
            `);
        }

        if (email && acesso) {
            operacoes.push(sql`UPDATE admins_sistema SET email = ${email} WHERE id = ${acesso.id}`);
        } else if (email) {
            operacoes.push(sql`INSERT INTO admins_sistema (nome, email, senha_hash, role, professor_id, ativo)
                VALUES (${nome}, ${email}, '', 'professor', ${idSobrevivente}, false)`);
        }
        await sql.transaction(operacoes);
        return NextResponse.json({ sucesso: true });
    } catch (error) {
        if ((error as { code?: string }).code === '23505') {
            return NextResponse.json({ error: 'Já existe um cadastro com estes dados. Confira o e-mail e as unidades.' }, { status: 409 });
        }
        console.error('Erro ao editar professor:', error);
        return NextResponse.json(
            { error: 'Falha ao salvar alterações do professor.' },
            { status: 500 }
        );
    }
}