import { after } from 'next/server';
import { randomUUID } from 'node:crypto';
import { despacharPushAluno } from '@/lib/push-aluno-fila';
import { sql } from '@/lib/db';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import { lerOperacaoR4 } from '@/lib/operacao-r4-db';
import { podeOperacao } from '@/lib/operacao-r4';
import { obterAgoraBahia } from '@/lib/horarios-reforco';
import { limiteImagemAviso, prepararImagemAviso, storageAviso } from '@/lib/imagem-aviso-coordenacao';

const json = (dados: object, status = 200) => Response.json(dados, { status, headers: { 'Cache-Control': 'private, no-store' } });
const podePublicar = async (role: 'admin' | 'atendimento' | 'professor') => role !== 'professor' &&
    podeOperacao(await lerOperacaoR4(), role, 'agenda');
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function GET(req: Request) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return json({}, 401);
    if (sessao.role === 'professor') {
        const [aviso] = await sql`SELECT a.id,a.titulo,a.mensagem, to_jsonb(a)->>'imagem' = 'true' AS imagem FROM r4_avisos_coordenacao a
            WHERE (a.publico='professores' OR (a.publico='especificos' AND ${sessao.id}=ANY(a.contas_professores)))
              AND NOT EXISTS (SELECT 1 FROM r4_avisos_professores_lidos l WHERE l.aviso_id=a.id AND l.conta_id=${sessao.id})
            ORDER BY a.criado_em,a.id LIMIT 1`;
        return json({ aviso: aviso ?? null });
    }

    if (!await podePublicar(sessao.role)) return json({}, 403);
    const busca = new URL(req.url).searchParams.get('busca')?.trim().slice(0, 100) ?? '';
    if (busca.length < 2) return json({ destinatarios: [] });
    const destinatarios = await sql`
        (SELECT a.id,a.nome_aluno AS nome,'aluno' AS tipo FROM alunos a
         JOIN responsaveis r ON r.id=a.responsavel_id
         WHERE a.ativo AND nullif(trim(r.pin_hash),'') IS NOT NULL AND strpos(lower(a.nome_aluno),lower(${busca}))>0
         ORDER BY a.nome_aluno,a.id LIMIT 12)
        UNION ALL
        (SELECT id,nome,'professor' AS tipo FROM admins_sistema
         WHERE role='professor' AND ativo AND strpos(lower(nome),lower(${busca}))>0
         ORDER BY nome,id LIMIT 12)
        ORDER BY nome,id`;
    return json({ destinatarios });
}

export async function POST(req: Request) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return json({}, 401);
    if (sessao.role === 'professor') {
        const dados = await req.json().catch(() => null);
        if (dados?.acao !== 'ler' || typeof dados.id !== 'string' || !uuid.test(dados.id)) return json({}, 403);
        await sql`INSERT INTO r4_avisos_professores_lidos(conta_id,aviso_id)
            SELECT ${sessao.id},a.id FROM r4_avisos_coordenacao a WHERE a.id=${dados.id}::uuid
            AND (a.publico='professores' OR (a.publico='especificos' AND ${sessao.id}=ANY(a.contas_professores)))
            ON CONFLICT DO NOTHING`;
        return json({ ok: true });
    }
    if (!await podePublicar(sessao.role)) return json({ error: 'Acesso restrito.' }, 403);
    const multipart = req.headers.get('content-type')?.startsWith('multipart/form-data');
    if (multipart && Number(req.headers.get('content-length')) > limiteImagemAviso + 32768) {
        return json({ error: 'A imagem ultrapassa o limite permitido.' }, 413);
    }
    const formulario = multipart ? await req.formData().catch(() => null) : null;
    const dados = multipart ? {} : await req.json().catch(() => null);
    if (multipart && !formulario) return json({ error: 'Formulário inválido.' }, 400);
    if (formulario) {
        dados.titulo = formulario.get('titulo');
        dados.publico = formulario.get('publico');
        dados.validoAte = formulario.get('validoAte');
        try { dados.destinatarios = JSON.parse(String(formulario.get('destinatarios') ?? '[]')); }
        catch { return json({ error: 'Destinatários inválidos.' }, 400); }
    }
    const arquivo = formulario?.get('imagem');
    if (formulario && (!(arquivo instanceof File) || arquivo.size > limiteImagemAviso || arquivo.size < 16 || arquivo.type !== 'image/webp')) {
        return json({ error: 'Envie uma imagem WebP de até 750 KB.' }, 400);
    }
    const imagem = arquivo instanceof File ? await arquivo.arrayBuffer() : undefined;
    if (imagem) {
        const bytes = Buffer.from(imagem);
        if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
            return json({ error: 'O arquivo não é uma imagem WebP válida.' }, 400);
        }
    }
    const titulo = typeof dados?.titulo === 'string' ? dados.titulo.trim() : '';
    const validoAte = dados?.validoAte || null;
    if (validoAte !== null && (typeof validoAte !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(validoAte) ||
        !Number.isFinite(Date.parse(validoAte)) || new Date(validoAte).toISOString().slice(0, 10) !== validoAte ||
        validoAte < obterAgoraBahia().dataISO)) return json({ error: 'Informe uma validade de hoje em diante.' }, 400);
    const mensagem = typeof dados?.mensagem === 'string' ? dados.mensagem.trim() : '';
    const publico = dados?.publico ?? 'portal';
    if ((!imagem && (!titulo || !mensagem)) || titulo.length > 80 || mensagem.length > 1500 ||
        !['portal','professores','especificos'].includes(publico)) return json({ error: 'Confira o público, título e mensagem.' }, 400);

    let contasAlunos: number[] = [];
    let contasProfessores: number[] = [];
    if (publico === 'especificos') {
        const selecao: { id: number; tipo: string }[] = dados.destinatarios;
        if (!Array.isArray(selecao) || !selecao.length || selecao.length > 100 || selecao.some(item =>
            !item || !Number.isSafeInteger(item.id) || item.id < 1 || item.id > 2147483647 ||
            !['aluno','professor'].includes(item.tipo))) return json({ error: 'Selecione de 1 a 100 destinatários.' }, 400);
        const alunos = [...new Set(selecao.filter(item => item.tipo === 'aluno').map(item => item.id))];
        const professores = [...new Set(selecao.filter(item => item.tipo === 'professor').map(item => item.id))];
        const [familias, equipe] = await sql.transaction([
            sql`SELECT a.id,a.responsavel_id FROM alunos a JOIN responsaveis r ON r.id=a.responsavel_id
                WHERE a.id=ANY(${alunos}::int[]) AND a.ativo AND nullif(trim(r.pin_hash),'') IS NOT NULL`,
            sql`SELECT id FROM admins_sistema WHERE id=ANY(${professores}::int[]) AND role='professor' AND ativo`,
        ]);
        if (familias.length !== alunos.length || equipe.length !== professores.length) {
            return json({ error: 'Algum destinatário ficou indisponível. Revise a seleção.' }, 409);
        }
        contasAlunos = [...new Set(familias.map(item => Number(item.responsavel_id)))];
        contasProfessores = equipe.map(item => Number(item.id));
    }
    const id = randomUUID();
    let enviado = false;
    try {
        await prepararImagemAviso();
        if (imagem) {
            const upload = await storageAviso(id, 'POST', imagem);
            if (!upload.ok) return json({ error: 'Não foi possível enviar a imagem. Confira o Storage de comunicados.' }, 503);
            enviado = true;
        }
        await sql`INSERT INTO r4_avisos_coordenacao(id,titulo,mensagem,operador,publico,contas_alunos,contas_professores,imagem,valido_ate)
            VALUES (${id},${titulo},${mensagem},${sessao.nome + ' · Conta ' + sessao.id},${publico},
                ${contasAlunos}::int[],${contasProfessores}::int[],${Boolean(imagem)},${validoAte}::date)`;
    } catch {
        if (enviado) await storageAviso(id, 'DELETE').catch(() => {});
        return json({ error: 'Não foi possível publicar. Confira a configuração do Storage.' }, 503);
    }
    if (publico === 'portal' || contasAlunos.length) after(() => despacharPushAluno('coordenacao:' + id));
    return json({ ok: true });
}
