export type StatusSaldoPacote = 'saudavel' | 'acabando' | 'esgotado' | 'sem_pacote';

export const MINUTOS_POR_CREDITO_AULA = 100;

const arredondarCreditos = (valor: number) => Math.round(valor * 100) / 100;
const formatoCreditos = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

export function formatarCreditosAula(valor: number) {
    return formatoCreditos.format(arredondarCreditos(valor));
}

export function calcularSaldoPacote(totalPacote: number, aulasRealizadas: number, aulasAgendadas: number) {
    const realizadas = arredondarCreditos(aulasRealizadas);
    const agendadas = arredondarCreditos(aulasAgendadas);
    const aulasUtilizadas = arredondarCreditos(aulasRealizadas + aulasAgendadas);
    const aulasRestantes = Math.max(0, arredondarCreditos(totalPacote - aulasUtilizadas));
    const statusSaldo: StatusSaldoPacote = totalPacote === 0 ? 'sem_pacote'
        : aulasRestantes === 0 ? 'esgotado' : aulasRestantes <= 2 ? 'acabando' : 'saudavel';
    return { totalPacote, aulasRealizadas: realizadas, aulasAgendadas: agendadas, aulasUtilizadas, aulasRestantes, statusSaldo };
}

export type SaldoPacote = ReturnType<typeof calcularSaldoPacote>;
export type SaldoPacoteAluno = SaldoPacote & { modeloCobranca: 'pre_pago' | 'pos_pago' };
export const eventoPacotesR4 = 'r4:pacotes-atualizados';
