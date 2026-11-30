import { adicionarDiasISO } from './horarios-reforco';

export type RecorrenciaMapa = { modo: 'unica' | 'diaria' | 'semanal' | 'uteis' | 'personalizada'; dias: number[]; ate: string };
export type ConflitoMapa = { data: string; motivo: string };

export function datasRecorrenciaMapa(inicio: string, escolha: unknown): string[] {
    const r = escolha as Partial<RecorrenciaMapa> | null;
    if (r?.modo === 'unica') return [inicio];
    if (!r || !['diaria','semanal','uteis','personalizada'].includes(r.modo ?? '') ||
        typeof r.ate !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(r.ate) ||
        !Number.isFinite(Date.parse(r.ate)) || new Date(r.ate).toISOString().slice(0,10) !== r.ate ||
        r.ate < inicio || r.ate > adicionarDiasISO(inicio, 364)) return [];
    const diaInicial = new Date(inicio + 'T12:00:00Z').getUTCDay();
    const dias = r.modo === 'diaria' ? [0,1,2,3,4,5,6] : r.modo === 'uteis' ? [1,2,3,4,5] :
        r.modo === 'semanal' ? [diaInicial] : r.dias;
    if (!Array.isArray(dias) || !dias.length || dias.length > 7 || dias.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return [];
    const datas = [];
    for (let data = inicio; data <= r.ate; data = adicionarDiasISO(data, 1)) {
        if (dias.includes(new Date(data + 'T12:00:00Z').getUTCDay())) datas.push(data);
    }
    return datas;
}
