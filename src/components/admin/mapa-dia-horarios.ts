import { adicionarDiasISO, horaParaMinutos, obterAgoraBahia } from '@/lib/horarios-reforco';
import type { AgendamentoAdmin, BloqueioAdmin } from './types';

export const INICIO_MAPA = 8 * 60;
export const FIM_MAPA = 23 * 60;

export function alturaSlotMapa(intervalo: number, alturaDisponivel: number, minutosVisiveis: number) {
    const pixelsPorMinuto = Math.max(0.68, Math.min(0.90, alturaDisponivel / minutosVisiveis));
    return intervalo * pixelsPorMinuto;
}

export function relogioBahia() {
    const { dataISO, minutosDoDia } = obterAgoraBahia();
    return { data: dataISO, minuto: minutosDoDia };
}

export function intervaloAula(aula: AgendamentoAdmin) {
    const inicio = horaParaMinutos(aula.hora_inicio || aula.horario);
    const fim = horaParaMinutos(aula.hora_fim || '');
    return { inicio, fim: fim > inicio ? fim : inicio + (aula.duracao_minutos || 100) };
}

export function intervaloBloqueio(bloqueio: BloqueioAdmin, data: string) {
    const inicio = horaParaMinutos(bloqueio.hora_inicio);
    const fim = horaParaMinutos(bloqueio.hora_fim);
    if (fim === inicio) return null;
    if (data === bloqueio.data) return { inicio, fim: fim < inicio ? 1440 : fim };
    if (fim < inicio && data === adicionarDiasISO(bloqueio.data, 1)) {
        return { inicio: 0, fim };
    }
    return null;
}

export function recortarIntervalo(intervalo: { inicio: number; fim: number }) {
    const inicio = Math.max(INICIO_MAPA, intervalo.inicio);
    const fim = Math.min(FIM_MAPA, intervalo.fim);
    return fim > inicio ? { inicio, fim } : null;
}

export function distribuirSobreposicoes<T extends { inicio: number; fim: number; tipo: 'aula' | 'bloqueio' }>(
    itens: T[],
): (T & { faixa: number; totalFaixas: number })[] {
    const ordenados = [...itens].sort((a, b) => a.inicio - b.inicio ||
        Number(b.tipo === 'bloqueio') - Number(a.tipo === 'bloqueio') || b.fim - a.fim);
    const resultado: (T & { faixa: number; totalFaixas: number })[] = [];

    for (let inicio = 0; inicio < ordenados.length;) {
        let limite = inicio + 1;
        let fimGrupo = ordenados[inicio].fim;
        while (limite < ordenados.length && ordenados[limite].inicio < fimGrupo) {
            fimGrupo = Math.max(fimGrupo, ordenados[limite++].fim);
        }

        const grupo = ordenados.slice(inicio, limite);
        const fins = grupo.map(item => item.fim).sort((a, b) => a - b);
        let encerrados = 0;
        let totalFaixas = 1;
        grupo.forEach((item, indice) => {
            while (fins[encerrados] <= item.inicio) encerrados++;
            totalFaixas = Math.max(totalFaixas, indice + 1 - encerrados);
        });

        const ocupacao = Array<number>(totalFaixas).fill(-Infinity);
        const temBloqueio = grupo.some(item => item.tipo === 'bloqueio');
        for (const item of grupo) {
            const faixa = temBloqueio && item.tipo === 'aula'
                ? ocupacao.findLastIndex(fim => fim <= item.inicio)
                : ocupacao.findIndex(fim => fim <= item.inicio);
            ocupacao[faixa] = item.fim;
            resultado.push({ ...item, faixa, totalFaixas });
        }
        inicio = limite;
    }
    return resultado;
}

export function posicaoHorizontalMapa(faixa: number, totalFaixas: number) {
    const largura = 100 / totalFaixas;
    const intervalo = 3 / totalFaixas;
    return {
        left: `calc(${faixa * largura}% + ${faixa * intervalo}px)`,
        width: `calc(${largura}% - ${(totalFaixas - 1) * intervalo}px)`,
    };
}

export function consolidarBloqueiosMapa(
    itens: { inicio: number; fim: number; bloqueio: BloqueioAdmin }[],
) {
    type Item = (typeof itens)[number];
    const manuais = [...new Map(itens.filter(({ bloqueio }) => bloqueio.origem === 'manual').map((item) =>
        [JSON.stringify([item.inicio, item.fim, item.bloqueio.motivo, item.bloqueio.descricao]), item])).values()];
    const importados: Item[] = [];
    for (const item of itens.filter(({ bloqueio }) => bloqueio.origem !== 'manual').sort((a, b) => a.inicio - b.inicio)) {
        const anterior = importados.at(-1);
        if (anterior && anterior.fim > item.inicio) anterior.fim = Math.max(anterior.fim, item.fim);
        else importados.push({ ...item });
    }
    return [...manuais, ...importados];
}
