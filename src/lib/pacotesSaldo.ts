export type StatusSaldoPacote = 'saudavel' | 'acabando' | 'esgotado' | 'sem_pacote';

export function calcularSaldoPacote(totalPacote: number, aulasRealizadas: number, aulasAgendadas: number) {
    const aulasUtilizadas = aulasRealizadas + aulasAgendadas;
    const aulasRestantes = Math.max(0, totalPacote - aulasUtilizadas);
    const statusSaldo: StatusSaldoPacote = totalPacote === 0 ? 'sem_pacote'
        : aulasRestantes === 0 ? 'esgotado' : aulasRestantes <= 2 ? 'acabando' : 'saudavel';
    return { totalPacote, aulasRealizadas, aulasAgendadas, aulasUtilizadas, aulasRestantes, statusSaldo };
}

export type SaldoPacote = ReturnType<typeof calcularSaldoPacote>;
export type SaldoPacoteAluno = SaldoPacote & { modeloCobranca: 'pre_pago' | 'pos_pago' };
export const eventoPacotesR4 = 'r4:pacotes-atualizados';
