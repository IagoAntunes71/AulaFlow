import { after } from 'next/server';
import { despacharPushAluno } from '@/lib/push-aluno-fila';
import { sql } from '@/lib/db';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import { lerOperacaoR4 } from '@/lib/operacao-r4-db';
import { podeOperacao } from '@/lib/operacao-r4';
import { cotarPacote } from '@/services/pixWalletService';

const formas = ['Pix Presencial','Cartão de Crédito','Cartão de Débito','Dinheiro / Transferência'];
const resposta = (dados: object, status = 200) => Response.json(dados, { status, headers: { 'Cache-Control': 'private, no-store' } });

async function equipe() {
    const sessao = await lerSessaoAdmin();
    return sessao && sessao.role !== 'professor' && podeOperacao(await lerOperacaoR4(), sessao.role, 'agenda') ? sessao : null;
}

export async function GET(req: Request) {
    try {
        if (!await equipe()) return resposta({ error: 'Acesso restrito.' }, 403);
        const params = new URL(req.url).searchParams;
        if (params.get('cotacao') === '1') {
            const [{ avulso }] = await sql`SELECT r4_valor_aula_centavos(100) AS avulso`;
            return resposta({ avulso: Number(avulso) });
        }
        const busca = new URL(req.url).searchParams.get('busca')?.trim().slice(0,100) ?? '';
        if (busca.length < 2) return resposta({ familias: [] });
        const digitos = busca.replace(/\D/g, '');
        const familias = await sql`SELECT r.id,r.nome,r.telefone_formatado AS telefone,
            ARRAY(SELECT a.id FROM alunos a WHERE a.responsavel_id=r.id AND a.ativo ORDER BY a.nome_aluno,a.id) AS alunos_ids,
            ARRAY(SELECT a.nome_aluno FROM alunos a WHERE a.responsavel_id=r.id AND a.ativo ORDER BY a.nome_aluno,a.id) AS alunos
            FROM responsaveis r WHERE EXISTS (SELECT 1 FROM alunos a WHERE a.responsavel_id=r.id AND a.ativo)
            AND (strpos(lower(r.nome),lower(${busca}))>0
              OR (length(${digitos})>=3 AND strpos(regexp_replace(r.telefone,'[^0-9]','','g'),${digitos})>0)
              OR EXISTS (SELECT 1 FROM alunos a WHERE a.responsavel_id=r.id AND a.ativo AND strpos(lower(a.nome_aluno),lower(${busca}))>0))
            ORDER BY r.nome,r.id LIMIT 15`;
        return resposta({ familias });
    } catch { return resposta({ error: 'Falha ao buscar famílias.' }, 503); }
}

export async function POST(req: Request) {
    try {
        const sessao = await equipe();
        if (!sessao) return resposta({ error: 'Acesso restrito.' }, 403);
        const d = await req.json().catch(() => null);
        if (!d || typeof d.id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(d.id) ||
            !Number.isSafeInteger(d.conta) || d.conta <= 0 || typeof d.mes !== 'string' ||
            !/^20\d{2}-(0[1-9]|1[0-2])$/.test(d.mes) || !formas.includes(d.forma)) {
            return resposta({ error: 'Confira família, competência e forma de pagamento.' }, 400);
        }
        const aulas = d.pacote === 'personalizado' ? d.aulas : Number(d.pacote);
        if (!Number.isSafeInteger(aulas) || aulas < 1 || aulas > 100 ||
            (d.pacote !== 'personalizado' && ![1,4,8,12].includes(aulas))) return resposta({ error: 'Pacote inválido.' }, 400);
        const [{ avulso }] = await sql`SELECT r4_valor_aula_centavos(100) AS avulso`;
        const pago = d.pacote === 'personalizado' ? d.pago : cotarPacote(aulas, Number(avulso)).total;
        if (!Number.isSafeInteger(pago) || pago < 1 || pago > 10000000) return resposta({ error: 'Valor inválido.' }, 400);
        const operador = sessao.nome + ' · Conta ' + sessao.id;
        const observacao = typeof d.observacao === 'string' ? d.observacao.trim().slice(0,250) : '';
        const [, [lancamento]] = await sql.transaction([
            sql`SELECT pg_advisory_xact_lock(51940,${d.conta}::int)`,
            sql`WITH venda AS (
                INSERT INTO r4_pacotes_atendimento(id,responsavel_id,competencia,aulas,pago_centavos,forma,observacao,operador)
                SELECT ${d.id}::uuid,${d.conta},${d.mes + '-01'}::date,${aulas},${pago},${d.forma},${observacao},${operador}
                WHERE EXISTS (SELECT 1 FROM alunos WHERE responsavel_id=${d.conta} AND ativo)
                ON CONFLICT(id) DO NOTHING RETURNING *
            ), movimento AS (
                INSERT INTO r4_creditos_movimentos(responsavel_id,competencia,tipo,delta,valor,operador,referencia,nota)
                SELECT responsavel_id,competencia,'recarga',${aulas * Number(avulso)},${aulas * Number(avulso)},operador,
                  'pacote-atendimento:' || id,'Pacote creditado pelo Atendimento · ' || forma ||
                  CASE WHEN observacao='' THEN '' ELSE ' · ' || observacao END FROM venda RETURNING id
            )
            SELECT EXISTS(SELECT 1 FROM movimento) OR EXISTS(SELECT 1 FROM r4_pacotes_atendimento
                WHERE id=${d.id}::uuid AND responsavel_id=${d.conta} AND competencia=${d.mes + '-01'}::date
                AND aulas=${aulas} AND pago_centavos=${pago} AND forma=${d.forma} AND operador=${operador}) AS ok`,
        ]);
        if (lancamento?.ok) after(() => despacharPushAluno(`pacote:${d.id}`));
        return lancamento?.ok ? resposta({ ok: true, pagoCentavos: pago }) : resposta({ error: 'Família indisponível ou lançamento divergente.' }, 409);
    } catch { return resposta({ error: 'Falha ao lançar o pacote.' }, 503); }
}
