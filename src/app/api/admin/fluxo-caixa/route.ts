import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';
import { lerOperacaoR4 } from '@/lib/operacao-r4-db';
import { podeOperacao } from '@/lib/operacao-r4';
import { aulasCaixa, lancamentosCaixa } from '@/lib/fluxo-caixa-db';
import { METODOS_CAIXA, type DadosCaixa } from '@/lib/fluxo-caixa';

const mesValido = /^20\d{2}-(0[1-9]|1[0-2])$/;
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const chaveValida = /^(?:manual:[\da-f-]{36}|pacote:[\da-f-]{36}|pix:[\da-zA-Z_-]{1,25}|repasse:\d+|(?:boleto|reserva):(?:f\d+|a?\d+:20\d{2}-\d{2}))$/;
const erro = (error: string, status: number) => NextResponse.json({ error }, { status });
const inteiro = (n: unknown, min: number, max: number) => typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;
const texto = (s: unknown, max: number) => typeof s === 'string' && s.length <= max;
const dataValida = (data: unknown): data is string => {
    if (typeof data !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(data)) return false;
    const d = new Date(data + 'T12:00:00Z');
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === data;
};
const jsonPrivado = (dados: unknown) => NextResponse.json(dados, { headers: { 'Cache-Control': 'private, no-store' } });

async function autorizar(somenteConsulta = false) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return erro('Sessão expirada.', 401);
    const cfg = await lerOperacaoR4();
    if (!(somenteConsulta && sessao.role === 'atendimento') && !podeOperacao(cfg, sessao.role, 'fluxoCaixa')) return erro('Seu perfil não pode acessar o Fluxo de Caixa.', 403);
    return { operador: sessao.nome + ' · Conta ' + sessao.id, cfg };
}

export async function GET(req: NextRequest) {
    try {
        const auth = await autorizar(true);
        if (auth instanceof NextResponse) return auth;
        const params = req.nextUrl.searchParams;
        const arquivo = params.get('arquivo');
        if (arquivo) {
            if (!uuid.test(arquivo)) return erro('Arquivo inválido.', 400);
            const [linha] = await sql`SELECT nome, encode(conteudo,'base64') AS base64 FROM r4_fluxo_arquivos WHERE id = ${arquivo}`;
            if (!linha) return erro('Arquivo indisponível.', 404);
            return new NextResponse(new Uint8Array(Buffer.from(linha.base64, 'base64')), { headers: {
                'Content-Type': 'application/octet-stream',
                'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(linha.nome).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16)),
                'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
            } });
        }
        if (params.has('alunos')) {
            return jsonPrivado(await sql`SELECT id, nome_aluno AS nome FROM alunos
                WHERE nullif(trim(nome_aluno),'') IS NOT NULL ORDER BY lower(nome_aluno), id`);
        }
        if (params.has('aluno')) {
            const alunoId = Number(params.get('aluno'));
            if (!inteiro(alunoId, 1, 2147483647)) return erro('Aluno inválido.', 400);
            const aulas = await aulasCaixa([], alunoId, [], auth.cfg.desmarcadoSemRepasse);
            return jsonPrivado(aulas.filter(aula => !aula.acompanhamento).map(aula => ({ ...aula, valor: aula.modalidade === 'pacote' || aula.modalidade === 'avulsa_antecipada' ? 0 : aula.valor })));
        }
        const mes = params.get('mes') ?? '';
        if (!mesValido.test(mes)) return erro('Período inválido.', 400);
        return jsonPrivado(await lancamentosCaixa(mes, auth.cfg.desmarcadoSemRepasse));
    } catch (e) {
        console.error('Consultar Fluxo de Caixa:', e);
        return erro('Não foi possível consultar o Fluxo de Caixa.', 500);
    }
}

function validarDados(dados: DadosCaixa) {
    return dados && texto(dados.descritivo, 240) && dados.descritivo.trim() &&
        texto(dados.referencia, 160) && texto(dados.observacao, 4000) &&
        ['aberto', 'pago'].includes(dados.status) && Object.hasOwn(METODOS_CAIXA, dados.metodo) &&
        ['Aluno', 'Avulso', 'Despesa'].includes(dados.fonte) &&
        (dados.alunoId === null ? dados.fonte !== 'Aluno' : inteiro(dados.alunoId, 1, 2147483647)) &&
        inteiro(dados.parcelas, 1, 120) &&
        Array.isArray(dados.itens) && dados.itens.length <= 100 && dados.itens.every(item =>
            item && texto(item.descricao, 240) && item.descricao.trim() &&
            inteiro(item.quantidade, 1, 1000) && inteiro(item.valor, 0, 100000000)) &&
        dados.desconto && ['reais', 'percentual'].includes(dados.desconto.tipo) &&
        inteiro(dados.desconto.valor, 0, dados.desconto.tipo === 'percentual' ? 10000 : 100000000);
}

export async function PUT(req: NextRequest) {
    try {
        const auth = await autorizar();
        if (auth instanceof NextResponse) return auth;
        if (Number(req.headers.get('content-length')) > 4 * 1024 * 1024) {
            return erro('O envio excede o tamanho permitido.', 413);
        }
        const form = await req.formData();
        const payload = form.get('dados');
        if (typeof payload !== 'string' || payload.length > 100000) return erro('Confira os dados da fatura.', 400);
        let corpo;
        try { corpo = JSON.parse(payload); }
        catch { return erro('Confira os dados da fatura.', 400); }
        if (!corpo || typeof corpo !== 'object') return erro('Confira os dados da fatura.', 400);
        const { id, mes, tipo, data, versao, dados, aulas, arquivos } = corpo;
        if (typeof id !== 'string' || !chaveValida.test(id) || typeof mes !== 'string' || !mesValido.test(mes) ||
            !['entrada', 'saida'].includes(tipo) || !dataValida(data) || !inteiro(versao, 0, 2147483646) ||
            !validarDados(dados) || (tipo === 'saida' && dados.fonte !== 'Despesa') ||
            (tipo === 'entrada' && dados.fonte === 'Despesa') ||
            !Array.isArray(aulas) || aulas.length > 1500 || !aulas.every(n => inteiro(n, 1, 2147483647)) ||
            !Array.isArray(arquivos) || arquivos.length > 8 || !arquivos.every(a => typeof a === 'string' && uuid.test(a))) {
            return erro('Confira os campos obrigatórios, os itens e o desconto da fatura.', 400);
        }
        const anexos = form.getAll('arquivo');
        if (anexos.length + arquivos.length > 8 || anexos.some(a => !(a instanceof File) || a.size < 1 ||
            a.size > 1024 * 1024 || [...a.name].length > 180 || /[\u0000-\u001f]/.test(a.name) ||
            !/\.(pdf|png|jpe?g|webp)$/i.test(a.name))) {
            return erro('Anexe até 8 arquivos PDF ou imagem, de até 1 MB cada.', 400);
        }
        if (anexos.reduce((n, a) => n + (a as File).size, 0) > 3 * 1024 * 1024) {
            return erro('Envie até 3 MB de novos arquivos de cada vez.', 400);
        }
        const [anterior] = await lancamentosCaixa(mes, auth.cfg.desmarcadoSemRepasse, id);
        const manual = id.startsWith('manual:');
        if (!anterior && !manual) return erro('Lançamento indisponível.', 404);
        if ((anterior?.versao ?? 0) !== versao || (anterior && anterior.tipo !== tipo)) {
            return erro('O lançamento mudou. Feche e abra novamente para continuar.', 409);
        }
        if (dados.alunoId !== null) {
            const [aluno] = await sql`SELECT id FROM alunos WHERE id = ${dados.alunoId}`;
            if (!aluno) return erro('Aluno indisponível.', 400);
        }
        const { aulasOrigem = [] } = anterior ?? {};
        const extras = [...new Set<number>(aulas)].filter(n => !aulasOrigem.includes(n));
        if (extras.length) {
            const candidatas = await aulasCaixa([], null, extras, auth.cfg.desmarcadoSemRepasse);
            if (tipo !== 'entrada' || dados.fonte !== 'Aluno' || candidatas.length !== extras.length ||
                candidatas.some(aula => aula.acompanhamento || aula.alunoId !== dados.alunoId)) {
                return erro('Vincule apenas atendimentos disponíveis do aluno selecionado.', 400);
            }
        }
        if (anterior?.alunoId && anterior.alunoId !== dados.alunoId &&
            anterior.aulasOrigem.some(n => aulas.includes(n))) {
            return erro('Desvincule os atendimentos do aluno anterior antes de alterar o aluno.', 400);
        }
        const removidas = [...new Set([...(anterior?.removidas ?? []), ...aulasOrigem])].filter(n => !aulas.includes(n));
        const novos = await Promise.all((anexos as File[]).map(async arquivo => ({
            id: randomUUID(), nome: arquivo.name, base64: Buffer.from(await arquivo.arrayBuffer()).toString('base64'),
        })));
        const { descritivo, status, metodo, fonte, alunoId, referencia, observacao, parcelas, itens, desconto } = dados;
        const registro = {
            descritivo: descritivo.trim(), status, metodo, fonte, alunoId, referencia, observacao, parcelas, itens, desconto,
            origem: anterior?.origem ?? (tipo === 'saida' ? 'saida' : metodo === 'boleto' ? 'boleto' :
                metodo === 'pacote' ? 'antecipado' : metodo === 'sem_cobertura' ? 'sem_cobertura' : 'manual'),
            competencia: anterior?.competencia ?? data.slice(0, 7),
            mesOrigem: anterior?.mesOrigem ?? anterior?.data.slice(0, 7) ?? data.slice(0, 7), removidas,
        };
        const [salvo] = await sql`
            WITH salvo AS (
                INSERT INTO r4_fluxo_lancamentos(id,tipo,data,operador,dados)
                VALUES (${id},${tipo},${data}::date,${auth.operador},${JSON.stringify(registro)}::jsonb)
                ON CONFLICT (id) DO UPDATE SET data = excluded.data, dados = excluded.dados,
                    operador = excluded.operador, versao = r4_fluxo_lancamentos.versao + 1
                WHERE r4_fluxo_lancamentos.versao = ${versao}
                RETURNING id,tipo,versao
            ), retirar AS (
                DELETE FROM r4_fluxo_atendimentos a USING salvo s
                WHERE a.lancamento_id = s.id AND NOT (a.aula_id = ANY(${extras}::bigint[]))
            ), vincular AS (
                INSERT INTO r4_fluxo_atendimentos(lancamento_id,tipo,aula_id)
                SELECT s.id,s.tipo,n FROM salvo s CROSS JOIN unnest(${extras}::bigint[]) AS n
                ON CONFLICT (lancamento_id,aula_id) DO NOTHING
            ), remover_arquivos AS (
                DELETE FROM r4_fluxo_arquivos a USING salvo s
                WHERE a.lancamento_id = s.id AND NOT (a.id = ANY(${arquivos}::uuid[]))
            ), anexar AS (
                INSERT INTO r4_fluxo_arquivos(id,lancamento_id,nome,conteudo)
                SELECT n.id,s.id,n.nome,decode(n.base64,'base64') FROM salvo s
                CROSS JOIN jsonb_to_recordset(${JSON.stringify(novos)}::jsonb) AS n(id uuid,nome text,base64 text)
            ) SELECT versao FROM salvo
        `;
        return salvo ? jsonPrivado({ sucesso: true }) : erro('Outro operador alterou este lançamento. Abra-o novamente.', 409);
    } catch (e) {
        if ((e as { code?: string })?.code === '23505') return erro('Um atendimento já está vinculado a outro lançamento.', 409);
        console.error('Salvar Fluxo de Caixa:', e);
        return erro('Não foi possível salvar o lançamento.', 500);
    }
}

export async function DELETE(req: NextRequest) {
    try {
        const auth = await autorizar();
        if (auth instanceof NextResponse) return auth;
        const id = req.nextUrl.searchParams.get('id') ?? '';
        const versao = Number(req.nextUrl.searchParams.get('versao'));
        if (!id.startsWith('manual:') || !uuid.test(id.slice(7)) || !inteiro(versao, 1, 2147483647)) {
            return erro('Informe um lançamento manual válido.', 400);
        }
        const [excluido] = await sql`DELETE FROM r4_fluxo_lancamentos WHERE id = ${id} AND versao = ${versao} RETURNING id`;
        return excluido ? jsonPrivado({ sucesso: true }) : erro('O lançamento já mudou ou foi removido.', 409);
    } catch (e) {
        console.error('Excluir lançamento:', e);
        return erro('Não foi possível excluir o lançamento.', 500);
    }
}

