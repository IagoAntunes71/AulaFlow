import { after } from 'next/server';
import { despacharPushAluno } from '@/lib/push-aluno-fila';
import { randomUUID } from 'node:crypto';
import { sql } from '@/lib/db';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import { lerOperacaoR4 } from '@/lib/operacao-r4-db';
import { podeOperacao } from '@/lib/operacao-r4';

export async function POST(req: Request) {
    const sessao = await lerSessaoAdmin();
    if (!sessao || sessao.role === 'professor' || !podeOperacao(await lerOperacaoR4(),sessao.role,'agenda')) return Response.json({error:'Acesso restrito.'},{status:403});
    const dados = await req.json().catch(() => null);
    const titulo = typeof dados?.titulo === 'string' ? dados.titulo.trim() : '';
    const mensagem = typeof dados?.mensagem === 'string' ? dados.mensagem.trim() : '';
    if (!titulo || titulo.length>80 || !mensagem || mensagem.length>1500) return Response.json({error:'Confira o título e a mensagem.'},{status:400});
    const id = randomUUID();
    await sql`INSERT INTO r4_avisos_coordenacao(id,titulo,mensagem,operador) VALUES
        (${id},${titulo},${mensagem},${sessao.nome + ' · Conta ' + sessao.id})`;
    after(() => despacharPushAluno(`coordenacao:${id}`));
    return Response.json({ok:true});
}
