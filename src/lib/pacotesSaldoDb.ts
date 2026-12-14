import { sql } from '@/lib/db';
import { calcularSaldoPacote, MINUTOS_POR_CREDITO_AULA, type SaldoPacoteAluno } from '@/lib/pacotesSaldo';

export async function buscarSaldosPacotes(ids: number[], competencia: string) {
    const saldos = new Map<number, SaldoPacoteAluno>();
    if (!ids.length) return saldos;

    const linhas = await sql`SELECT a.id, a.modelo_cobranca, s.total, s.minutos_realizados, s.minutos_agendados
        FROM alunos a CROSS JOIN LATERAL r4_saldo_pacote_minutos(a.id, ${competencia}::date) s
        WHERE a.id = ANY(${ids}::int[])`;
    for (const linha of linhas) {
        saldos.set(Number(linha.id), {
            ...calcularSaldoPacote(
                Number(linha.total),
                Number(linha.minutos_realizados) / MINUTOS_POR_CREDITO_AULA,
                Number(linha.minutos_agendados) / MINUTOS_POR_CREDITO_AULA,
            ),
            modeloCobranca: linha.modelo_cobranca === 'pre_pago' ? 'pre_pago' : 'pos_pago',
        });
    }
    return saldos;
}
