import type { PaginaAdmin } from './admin-navegacao';

export const rotulosAbasAdmin: Record<PaginaAdmin, string> = {
    inicio: 'Painel',
    mapa: 'Mapa do Dia',
    agendamentos: 'Agendamentos',
    alunos: 'Alunos',
    textos: 'Textos do sistema',
    datas: 'Datas de agendamento',
    professores: 'Professores',
    unidades: 'Unidades',
    whatsapp: 'WhatsApp',
    configuracoes: 'Configurações',
    'controle-alunos': 'Controle de Alunos',
    recepcao: 'Recepção',
    'pix-fechamento': 'Pix & Fechamento',
    'painel-reforco': 'Painel do Reforço',
    'fluxo-caixa': 'Fluxo de Caixa',
    metas: 'Metas',
    portal: 'Configuração do Portal do Aluno',
    'portal-textos': 'Textos do Portal do Aluno',
    'portal-regras': 'Regras do Portal do Aluno',
};

export function tituloAbaR4(rotulo: string) {
    return rotulo + ' | R4 Ensina';
}
