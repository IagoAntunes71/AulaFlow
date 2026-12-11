import { NextRequest, NextResponse } from 'next/server';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';

function dataValida(valor: unknown): valor is string {
    if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor) || valor.startsWith('0000')) return false;
    const data = new Date(valor + 'T00:00:00Z');
    return Number.isFinite(data.getTime()) && data.toISOString().slice(0, 10) === valor;
}

const idValido = (valor: unknown): valor is number =>
    typeof valor === 'number' && Number.isInteger(valor) && valor > 0 && valor <= 2147483647;

export async function GET(req: NextRequest) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return NextResponse.json({ error: 'Acesso restrito à equipe.' }, { status: 401 });
    const datas = [...new Set((req.nextUrl.searchParams.get('datas') ?? '').split(','))];
    if (datas.length > 366 || !datas.every(dataValida)) {
        return NextResponse.json({ error: 'Informe datas válidas.' }, { status: 400 });
    }
    const distribuicoes = await sql`
        SELECT d.professor_id, to_char(d.data, 'YYYY-MM-DD') AS data, coalesce(u.unidade_presencial_id, d.unidade_id) AS unidade_id
        FROM r4_distribuicao_unidades d
        JOIN unidades u ON u.id = d.unidade_id AND u.ativa
        WHERE d.data = ANY(${datas}::date[])
    `;
    return NextResponse.json({ distribuicoes });
}

export async function PUT(req: NextRequest) {
    const sessao = await lerSessaoAdmin();
    if (!sessao || sessao.role !== 'admin') {
        return NextResponse.json({ error: 'Apenas administradores podem salvar a distribuição.' }, { status: sessao ? 403 : 401 });
    }

    const body = await req.json().catch(() => null);
    const data: unknown = body?.data;
    const alteracoes: unknown = body?.alteracoes;
    if (!dataValida(data) || !Array.isArray(alteracoes) || !alteracoes.length || alteracoes.length > 500 ||
        !alteracoes.every(item => item && idValido(item.professor_id) &&
            (item.unidade_id === null || idValido(item.unidade_id))) ||
        new Set(alteracoes.map(item => item.professor_id)).size !== alteracoes.length) {
        return NextResponse.json({ error: 'Confira a data, os professores e as unidades.' }, { status: 400 });
    }

    const [resultado] = await sql`
        WITH entrada AS (
            SELECT * FROM jsonb_to_recordset(${JSON.stringify(alteracoes)}::jsonb)
            AS e(professor_id int, unidade_id int)
        ), validos AS (
            SELECT e.professor_id, e.unidade_id
            FROM entrada e JOIN professores p ON p.id = e.professor_id AND p.ativo
            LEFT JOIN unidades u ON u.id = e.unidade_id AND u.ativa AND u.unidade_presencial_id IS NULL
            WHERE e.unidade_id IS NULL OR u.id IS NOT NULL
        ), validacao AS (
            SELECT (SELECT count(*) FROM validos) = (SELECT count(*) FROM entrada) AS ok
        ), removidos AS (
            DELETE FROM r4_distribuicao_unidades d USING validos v, validacao
            WHERE validacao.ok AND d.data = ${data}::date AND d.professor_id = v.professor_id AND v.unidade_id IS NULL
        ), gravados AS (
            INSERT INTO r4_distribuicao_unidades (data, professor_id, unidade_id)
            SELECT ${data}::date, v.professor_id, v.unidade_id FROM validos v, validacao
            WHERE validacao.ok AND v.unidade_id IS NOT NULL ORDER BY v.professor_id
            ON CONFLICT (data, professor_id) DO UPDATE SET unidade_id = EXCLUDED.unidade_id
        )
        SELECT ok FROM validacao
    `;
    if (!resultado?.ok) {
        return NextResponse.json({ error: 'Um professor ou unidade ficou indisponível. Atualize e tente novamente.' }, { status: 409 });
    }
    return NextResponse.json({ sucesso: true });
}
