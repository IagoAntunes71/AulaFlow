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
