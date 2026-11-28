export const EVENTOS_WHATSAPP = ['confirmacao', 'lembrete', 'evolucao'] as const;
export type EventoWhatsApp = typeof EVENTOS_WHATSAPP[number];
export type ModeloWhatsApp = {
    modelo: string;
    modo: 'padrao' | 'piloto' | 'ativo';
    telefone_piloto: string;
    antecedencia: number;
    pausado: boolean;
};

const exemplos = {
    aluno: 'Marina Santos', data: '03/12/2026', horario: '14:30', materia: 'Matemática',
    professor: 'Alex Souza', unidade: 'Itaigara',
    evolucao: '*📚 Conteúdo Trabalhado*\nRevisamos equações.\n\n*✅ Desempenho*\nResolveu os exercícios com autonomia.',
};
export const VARIAVEIS_MODELO = exemplos;
export const TITULOS_MODELO: Record<EventoWhatsApp, string> = {
    confirmacao: 'Confirmação de agendamento',
    lembrete: 'Lembrete da aula',
    evolucao: 'Evolução da aula',
};
const textos: Record<EventoWhatsApp, string> = {
    confirmacao: 'Olá! A aula de {{aluno}} está agendada para {{data}}, às {{horario}}.\n\n{{materia}} com {{professor}} · {{unidade}}\n\nUse os botões abaixo para confirmar ou cancelar.',
    lembrete: 'Olá! Este é um lembrete da aula de {{aluno}} em {{data}}, às {{horario}}.\n\n{{materia}} com {{professor}} · {{unidade}}',
    evolucao: 'Olá! Segue a evolução de {{aluno}} na aula de {{materia}} em {{data}}.\n\n{{evolucao}}',
};

export function modeloPadrao(evento: EventoWhatsApp): ModeloWhatsApp {
    return { modelo: textos[evento], modo: 'padrao', telefone_piloto: '', antecedencia: 24, pausado: false };
}

export function renderizarModelo(modelo: string, valores: Partial<Record<keyof typeof exemplos, string>>) {
    return modelo.replace(/{{\s*([\w]+)\s*}}/g, (token, chave: keyof typeof exemplos) => Object.hasOwn(valores, chave) ? valores[chave] ?? token : token);
}

export function numeroPiloto(valor: string) {
    const numero = valor.replace(/\D/g, '');
    if (/^55[1-9][0-9]{9,10}$/.test(numero)) return numero;
    return /^[1-9][0-9]{9,10}$/.test(numero) ? '55' + numero : '';
}

export function validarModelo(evento: EventoWhatsApp, entrada: ModeloWhatsApp) {
    if (typeof entrada?.modelo !== 'string' || !entrada.modelo.trim() || entrada.modelo.length > 4000)
        return 'Informe um texto de até 4.000 caracteres.';
    const chaves = [...entrada.modelo.matchAll(/{{\s*([^{}]+?)\s*}}/g)].map((m) => m[1].trim());
    if (chaves.some((chave) => !Object.hasOwn(exemplos, chave) || (chave === 'evolucao' && evento !== 'evolucao')) ||
        /{{|}}/.test(entrada.modelo.replace(/{{[^{}]+}}/g, ''))) return 'Confira as variáveis da mensagem.';
    if (evento === 'evolucao' && !chaves.includes('evolucao')) return 'Inclua a variável {{evolucao}}.';
    if (!['padrao', 'piloto', 'ativo'].includes(entrada.modo)) return 'Modo inválido.';
    if (typeof entrada.telefone_piloto !== 'string' || (entrada.modo === 'piloto' && !numeroPiloto(entrada.telefone_piloto)))
        return 'Informe o WhatsApp de teste com DDD.';
    if (!Number.isInteger(entrada.antecedencia) || entrada.antecedencia < 2 || entrada.antecedencia > 168 ||
        typeof entrada.pausado !== 'boolean') return 'Confira a configuração do agendamento.';
    return null;
}
