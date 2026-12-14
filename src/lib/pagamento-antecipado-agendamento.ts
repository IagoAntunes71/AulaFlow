export const FORMAS_ANTECIPADO = ['Pix Presencial', 'Cartão de Crédito', 'Cartão de Débito', 'Dinheiro / Transferência'] as const;

export type CotacaoAntecipado = {
    aluno: number;
    nome: string;
    mes: string;
    minutos: number;
    avulso: number;
    base: number;
    responsavel: boolean;
};

export type PlanoAntecipado = CotacaoAntecipado & {
    forma: typeof FORMAS_ANTECIPADO[number];
    tipo: 'pacote' | 'avulso';
    aulas: number;
};

export function validarPlanoAntecipado(input: unknown, alunos: number[]): PlanoAntecipado[] | null {
    if (!Array.isArray(input) || input.length > 64) return null;
    const chaves = new Set<string>();
    const plano: PlanoAntecipado[] = [];
    for (const item of input) {
        if (!item || !alunos.includes(item.aluno) || typeof item.mes !== 'string' ||
            !/^20\d{2}-(0[1-9]|1[0-2])$/.test(item.mes) || !FORMAS_ANTECIPADO.includes(item.forma) ||
            !['avulso', 'pacote'].includes(item.tipo) || !Number.isInteger(item.aulas) || item.aulas < 1 || item.aulas > 100 ||
            ![item.minutos, item.avulso, item.base].every(n => Number.isSafeInteger(n) && n > 0 && n <= 100000000)) return null;
        const chave = item.aluno + ':' + item.mes;
        if (chaves.has(chave)) return null;
        chaves.add(chave);
        const { aluno, mes, minutos, avulso, base, forma, tipo, aulas } = item;
        plano.push({ aluno, mes, minutos, avulso, base, forma, tipo, aulas, nome: '', responsavel: true });
    }
    return plano;
}

