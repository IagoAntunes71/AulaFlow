export const preferenciasProfessor = {
    marcada: { rotulo: 'Novos agendamentos', descricao: 'Aulas adicionadas para hoje ou amanhã.', padrao: true },
    cancelada: { rotulo: 'Cancelamento de aula', descricao: 'Quando o responsável cancela pelo link da R4.', padrao: true },
    lembrete_aula: { rotulo: 'Lembrete 30 min antes da aula', descricao: 'Um aviso antes de cada aula agendada.', padrao: false },
    feedback_aluno: { rotulo: 'Novos feedbacks de alunos', descricao: 'Envio ainda indisponível no Portal do Aluno.', padrao: false },
    coordenacao: { rotulo: 'Avisos da coordenação', descricao: 'Envio ainda indisponível para a coordenação.', padrao: false },
};

export type PreferenciaProfessor = keyof typeof preferenciasProfessor;

export const preferenciasPadrao = Object.fromEntries(
    Object.entries(preferenciasProfessor).map(([chave, item]) => [chave, item.padrao]),
) as Record<PreferenciaProfessor, boolean>;
