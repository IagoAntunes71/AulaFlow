export const preferenciaPushPix = 'Aprovação de créditos Pix';
export const eventoNotificacoesPortal = 'r4-notificacoes-atualizar';

export type AvisoPortal = {
    id: string; tipo: 'credito' | 'aula'; aulas?: number | null;
    descricao?: string | null; data: string; lida: boolean;
};

export function simularAvisoCredito(aulas: number) {
    if (process.env.NODE_ENV !== 'development') return;
    window.dispatchEvent(new CustomEvent(eventoNotificacoesPortal, {
        detail: { id: crypto.randomUUID(), tipo: 'credito', aulas, data: new Date().toISOString(), lida: false },
    }));
}

export async function registrarAssinaturaPush(registro: ServiceWorkerRegistration, chavePublica: string) {
    return await registro.pushManager.getSubscription() ?? await registro.pushManager.subscribe({
        applicationServerKey: chavePublica, userVisibleOnly: true,
    });
}

export async function exibirPushCredito(aviso: AvisoPortal) {
    if (aviso.tipo !== 'credito' || !('Notification' in window) || Notification.permission !== 'granted') return;
    const opcoes = { body: 'Confira os créditos na carteira da família.', tag: 'r4-credito-' + aviso.id };
    const registro = await navigator.serviceWorker?.getRegistration(location.origin + '/');
    if (registro?.active) await registro.showNotification('Crédito aprovado', opcoes);
    else new Notification('Crédito aprovado', opcoes);
}
