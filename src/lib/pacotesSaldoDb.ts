import { sql } from '@/lib/db';
import { calcularSaldoPacote, type SaldoPacoteAluno } from '@/lib/pacotesSaldo';

export async function buscarSaldosPacotes(ids: number[], competencia: string) {
    const saldos = new Map<number, SaldoPacoteAluno>();
    if (!ids.length) return saldos;

    const linhas = await sql`SELECT a.id, a.modelo_cobranca, s.total, s.realizadas, s.agendadas
        FROM alunos a CROSS JOIN LATERAL r4_saldo_pacote_aulas(a.id, ${competencia}::date) s
        WHERE a.id = ANY(${ids}::int[])`;
    for (const linha of linhas) {
        saldos.set(Number(linha.id), {
            ...calcularSaldoPacote(Number(linha.total), Number(linha.realizadas), Number(linha.agendadas)),
            modeloCobranca: linha.modelo_cobranca === 'pre_pago' ? 'pre_pago' : 'pos_pago',
        });
    }
    return saldos;
}
