import { NextRequest, NextResponse } from 'next/server';
import { lerSessaoAdmin, type SessaoAdmin } from '@/lib/admin-auth';
import { calcularHoraFim } from '@/lib/agenda-status-r4';
import { sql } from '@/lib/db';
import { adicionarDiasISO, horaParaMinutos, obterAgoraBahia } from '@/lib/horarios-reforco';

let preparo: Promise<unknown> | undefined;
function prepararBloqueios() {
    preparo ??= sql`ALTER TABLE r4_bloqueios_agenda
        ADD COLUMN IF NOT EXISTS origem TEXT DEFAULT 'manual',
        ADD COLUMN IF NOT EXISTS descricao TEXT,
        ADD COLUMN IF NOT EXISTS criado_por_nome TEXT,
        ADD COLUMN IF NOT EXISTS ocorrencia_id UUID,
        ADD COLUMN IF NOT EXISTS recorrencia_semanas SMALLINT`
        .catch((erro) => { preparo = undefined; throw erro; });
    return preparo;
}

function erro(error: string, status: number) {
    return NextResponse.json({ error }, { status });
}

function ator(sessao: SessaoAdmin) {
    const cargo = sessao.role === 'professor' ? ' · Professor' : '';
    return sql`SELECT set_config('r4.ator_agenda', ${sessao.nome + cargo + ' · Conta ' + sessao.id}, true)`;
}

function podeGerenciar(sessao: SessaoAdmin) {
    return sql`(${sessao.role !== 'professor'} OR EXISTS (
        SELECT 1 FROM professores p JOIN professores vinculado ON vinculado.id = ${sessao.professor_id}
        WHERE p.id = b.professor_id AND
            (p.id = vinculado.id OR nullif(p.grupo_professor, '') = nullif(vinculado.grupo_professor, ''))
    ))`;
}

function validarHorario(body: Record<string, unknown>) {
    const data = String(body.data ?? '');
    const inicio = String(body.hora_inicio ?? '');
    const duracao = Number(body.duracao_minutos ?? 60);
    if (!/^20\d{2}-\d{2}-\d{2}$/.test(data) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(inicio)
        || !Number.isInteger(duracao) || duracao < 10 || duracao > 840) return null;
    const dia = new Date(data + 'T12:00:00Z');
    if (!Number.isFinite(dia.getTime()) || dia.toISOString().slice(0, 10) !== data
        || horaParaMinutos(inicio) + duracao >= 1440) return null;
    return { data, inicio, fim: calcularHoraFim(inicio, duracao) };
}

async function salvar(req: NextRequest, editar: boolean) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return erro('Não autorizado.', 401);

    try {
        const body = await req.json();
        if (!body || typeof body !== 'object' || body.acao || body.confirmado !== true) return erro('Abra o formulário atualizado de bloqueios e tente novamente.', 400);
        const horario = validarHorario(body);
        if (!horario) return erro('Informe uma data válida e duração de 10 minutos a 14 horas, com término no mesmo dia.', 400);
        const { data, inicio, fim } = horario;
        const motivo = String(body.motivo ?? '').trim() || 'Bloqueio de agenda';
        const descricao = String(body.descricao ?? '').trim() || null;
        const id = Number(editar ? body.id : sessao.role === 'professor' ? sessao.professor_id : body.professor_id);
        const semanas = editar ? 1 : Number(body.recorrencia_semanas ?? 1);
        if (!Number.isSafeInteger(id) || id < 1) return erro(editar ? 'Bloqueio inválido.' : 'Informe o professor do bloqueio.', 400);
        if (!Number.isInteger(semanas) || semanas < 1 || semanas > 8) return erro('Recorrência inválida.', 400);

        if (!editar && sessao.role === 'professor') {
            const agora = obterAgoraBahia();
            if (data < agora.dataISO || (data === agora.dataISO && horaParaMinutos(inicio) < agora.minutosDoDia)) {
                return erro('Escolha um horário atual ou futuro.', 400);
            }
        }

        await prepararBloqueios();
        const [, , linhas] = await sql.transaction([
            sql`LOCK TABLE r4_bloqueios_agenda IN SHARE ROW EXCLUSIVE MODE`,
            ator(sessao),
            editar ? sql`WITH alvo AS (
                SELECT b.id, b.ocorrencia_id FROM r4_bloqueios_agenda b
                WHERE b.id = ${id} AND coalesce(b.origem, 'manual') = 'manual' AND ${podeGerenciar(sessao)}
            )
            UPDATE r4_bloqueios_agenda b
            SET motivo = ${motivo}, descricao = ${descricao}, data = ${data}::date,
                hora_inicio = ${inicio}::time, hora_fim = ${fim}::time, atualizado_em = now()
            FROM alvo
            WHERE (b.id = alvo.id OR b.ocorrencia_id = alvo.ocorrencia_id)
                AND coalesce(b.origem, 'manual') = 'manual' AND ${podeGerenciar(sessao)}
            RETURNING b.id` : sql`WITH dias AS MATERIALIZED (
                SELECT data, gen_random_uuid() AS ocorrencia_id
                FROM unnest(${Array.from({ length: semanas }, (_, i) => adicionarDiasISO(data, i * 7))}::date[]) AS dias(data)
            )
            INSERT INTO r4_bloqueios_agenda (
                professor_id, unidade_id, data, hora_inicio, hora_fim, motivo, descricao,
                origem, criado_por_nome, ocorrencia_id, recorrencia_semanas
            )
            SELECT p.id, p.unidade_id, dias.data, ${inicio}::time, ${fim}::time, ${motivo}, ${descricao},
                'manual', ${sessao.nome}, dias.ocorrencia_id, ${semanas}
            FROM professores alvo JOIN professores p ON p.id = alvo.id
                OR nullif(p.grupo_professor,'') = nullif(alvo.grupo_professor,'')
                OR (${sessao.role !== 'professor'} AND lower(trim(p.nome)) = lower(trim(alvo.nome)))
            CROSS JOIN dias
            WHERE alvo.id = ${id}
            RETURNING id`,
        ]);
        if (!linhas.length) return erro(editar ? 'Bloqueio indisponível para edição.' : 'Professor não encontrado.', 404);
        return NextResponse.json({ sucesso: true }, { status: editar ? 200 : 201 });
    } catch (falha) {
        console.error('Erro ao salvar bloqueio:', falha);
        return erro('Não foi possível salvar o bloqueio.', 500);
    }
}

export function POST(req: NextRequest) {
    return salvar(req, false);
}

export function PATCH(req: NextRequest) {
    return salvar(req, true);
}

export async function DELETE(req: NextRequest) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return erro('Não autorizado.', 401);
    const id = Number(req.nextUrl.searchParams.get('id'));
    if (!Number.isSafeInteger(id) || id < 1) return erro('Bloqueio inválido.', 400);

    try {
        await prepararBloqueios();
        const [, , linhas] = await sql.transaction([
            sql`LOCK TABLE r4_bloqueios_agenda IN SHARE ROW EXCLUSIVE MODE`,
            ator(sessao),
            sql`WITH alvo AS (
                SELECT b.id, b.ocorrencia_id FROM r4_bloqueios_agenda b
                WHERE b.id = ${id} AND coalesce(b.origem, 'manual') = 'manual' AND ${podeGerenciar(sessao)}
            )
            DELETE FROM r4_bloqueios_agenda b USING alvo
            WHERE (b.id = alvo.id OR b.ocorrencia_id = alvo.ocorrencia_id)
                AND coalesce(b.origem, 'manual') = 'manual' AND ${podeGerenciar(sessao)}
            RETURNING b.id`,
        ]);
        return linhas.length ? NextResponse.json({ sucesso: true }) : erro('Bloqueio indisponível para exclusão.', 404);
    } catch (falha) {
        console.error('Erro ao excluir bloqueio:', falha);
        return erro('Não foi possível excluir o bloqueio.', 500);
    }
}
