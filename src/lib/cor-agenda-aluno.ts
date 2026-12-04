export const COR_PADRAO_AGENDA_ALUNO = '#4A6B82';

export function corAgendaAluno(cor?: string | null) {
    return cor && /^#[0-9a-f]{6}$/i.test(cor) ? cor.toUpperCase() : COR_PADRAO_AGENDA_ALUNO;
}
