export const METODOS_CAIXA = {
    boleto: 'Boleto',
    pix: 'PIX',
    debito: 'Cartão de débito',
    credito: 'Cartão de crédito',
    dinheiro: 'Dinheiro',
    transferencia: 'Transferência bancária',
    pacote: 'Pré-pago (Pacote)',
    sem_cobertura: 'Pré-pago (Sem cobertura)',
};

export const FONTES_CAIXA = {
    boleto: 'Pós-pago (Boleto)',
    antecipado: 'Pré-pago (Pacote / Antecipado)',
    sem_cobertura: 'Pré-pago (Sem cobertura)',
    saida: 'Saídas / Repasses',
    manual: 'Entrada manual',
};

export type TipoCaixa = 'entrada' | 'saida';
export type StatusCaixa = 'aberto' | 'pago';
export type MetodoCaixa = keyof typeof METODOS_CAIXA;
export type FonteCaixa = 'Aluno' | 'Avulso' | 'Despesa';
export type ArquivoCaixa = { id: string; nome: string };
export type ItemCaixa = { descricao: string; quantidade: number; valor: number };
export type DescontoCaixa = { tipo: 'reais' | 'percentual'; valor: number };
export type AulaCaixa = {
    id: number;
    alunoId: number | null;
    aluno: string;
    professor: string;
    materia: string;
    duracao: number;
    data: string;
    status: string;
    statusFinanceiro?: StatusCaixa;
    valor: number;
};
export type DadosCaixa = {
    descritivo: string;
    status: StatusCaixa;
    metodo: MetodoCaixa;
    fonte: FonteCaixa;
    alunoId: number | null;
    referencia: string;
    observacao: string;
    parcelas: number;
    itens: ItemCaixa[];
    desconto: DescontoCaixa;
};
export type LancamentoCaixa = DadosCaixa & {
    id: string;
    versao: number;
    tipo: TipoCaixa;
    data: string;
    criacao: string;
    competencia: string;
    mesOrigem?: string;
    origem: keyof typeof FONTES_CAIXA;
    aulas: AulaCaixa[];
    arquivos: ArquivoCaixa[];
    itensOrigem: ItemCaixa[];
    aulasOrigem: number[];
    removidas: number[];
};

export function dadosCaixa(tipo: TipoCaixa): DadosCaixa {
    return {
        descritivo: '', status: 'aberto', metodo: 'pix', fonte: tipo === 'saida' ? 'Despesa' : 'Avulso',
        alunoId: null, referencia: '', observacao: '', parcelas: 1, itens: [],
        desconto: { tipo: 'reais', valor: 0 },
    };
}

export function totalCaixa(lancamento: LancamentoCaixa) {
    const bruto = [...lancamento.itensOrigem, ...lancamento.itens].reduce((n, item) => n + item.quantidade * item.valor, 0)
        + lancamento.aulas.reduce((n, aula) => n + aula.valor, 0);
    const desconto = lancamento.desconto.tipo === 'percentual'
        ? Math.round(bruto * lancamento.desconto.valor / 10000) : lancamento.desconto.valor;
    return Math.max(0, bruto - desconto);
}

export const moedaCaixa = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const reaisCaixa = (centavos: number) => moedaCaixa.format(centavos / 100);
export const servicoCaixa = (aula: AulaCaixa) => `${aula.materia} ${aula.duracao}'`;

