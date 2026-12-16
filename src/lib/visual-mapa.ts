import { CORES_STATUS_R4 } from './operacao-r4';

export const CORES_MAPA_R4: Record<string, string> = {
    confirmado: '#36d995',
    realizado: '#80ce56',
    desmarcado_com_cobranca: '#ebc918',
    desmarcado_sem_cobranca: '#f18e98',
    cancelado: '#a4a8af',
};

export function nomeResumidoMapa(nome: string) {
    const [primeiro] = nome.trim().replace(/^#\s*/, '').split(/\s+/);
    const colegio = nome.split(/\s+[-–—]\s+/).at(2);
    if (colegio) return primeiro + ' ' + colegio;
    return nome.trim().replace(/^#\s*/, '').split(/\s+/).slice(0,2).join(' ');
}

export const FUNDOS_STATUS_MAPA_R4: Record<string, string> = {
    agendado: '#8bdae5',
    confirmado: '#a3f1ce',
    realizado: '#b9e19d',
    desmarcado_com_cobranca: '#f5d777',
    desmarcado_sem_cobranca: '#f4b5bb',
    cancelado: '#d5d8dd',
};

export function textoSobreCorMapa(hex: string) {
    const rgb = [1, 3, 5].map((inicio) => {
        const canal = Number.parseInt(hex.slice(inicio, inicio + 2), 16) / 255;
        return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] > 0.179 ? '#000' : '#fff';
}

const FUNDOS_SOLIDOS_MAPA: Record<string, string> = { ...FUNDOS_STATUS_MAPA_R4, confirmado: '#9EE88B', agendado: '#5CD5E6', realizado: '#A5D879' };

export function escurecerCorSolida(cor: string) {
    const canais = [1, 3, 5].map((indice) =>
        Math.round(Number.parseInt(cor.slice(indice, indice + 2), 16) * 0.85).toString(16).padStart(2, '0'));
    return '#' + canais.join('');
}

function garantirContrasteCard(cor: string) {
    if (textoSobreCorMapa(escurecerCorSolida(cor)) !== '#fff') return cor;
    return '#' + [1, 3, 5].map(indice => {
        const valor = Number.parseInt(cor.slice(indice, indice + 2), 16);
        return Math.round(valor * .45 + 255 * .55).toString(16).padStart(2, '0');
    }).join('');
}

export function fundoStatusMapa(status: string, cor?: string | null) {
    return garantirContrasteCard(cor || FUNDOS_SOLIDOS_MAPA[status] || CORES_STATUS_R4[status] || '#DADEE5');
}
