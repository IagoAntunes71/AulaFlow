/// <reference lib="webworker" />

import { NetworkOnly, Serwist } from 'serwist';
import type { PrecacheEntry } from 'serwist';

declare const self: ServiceWorkerGlobalScope & { __SW_MANIFEST: PrecacheEntry[] };

const serwist = new Serwist({
    precacheEntries: self.__SW_MANIFEST,
    clientsClaim: true,
    runtimeCaching: [{
        matcher: ({ request, url, sameOrigin }) => {
            const scope = new URL(self.registration.scope).pathname;
            return request.mode === 'navigate' && sameOrigin &&
                (url.pathname === scope || url.pathname.startsWith(scope.endsWith('/') ? scope : scope + '/'));
        },
        handler: new NetworkOnly(),
    }],
    fallbacks: { entries: [{
        url: '/pwa/offline.htm',
        matcher: ({ request }) => request.mode === 'navigate',
    }] },
});
serwist.addEventListeners();

const escopo = new URL(self.registration.scope).pathname;
const equipe = escopo === '/admin' || escopo === '/admin/';
if (equipe || escopo === '/portal' || escopo === '/portal/') {
    self.addEventListener('push', (event) => {
        let dados: { title?: string; body?: string; tag?: string } = {};
        try { dados = event.data?.json() ?? {}; } catch { /* mantém o aviso padrão */ }
        event.waitUntil(self.registration.showNotification(typeof dados.title === 'string' ? dados.title : equipe ? 'R4 Equipe' : 'AulaFlow', {
            body: typeof dados.body === 'string' ? dados.body : 'Confira sua agenda.',
            tag: typeof dados.tag === 'string' ? dados.tag : 'r4-agenda',
            icon: equipe ? '/pwa/equipe-192.png' : '/pwa/portal-192.png',
        }));
    });
    self.addEventListener('notificationclick', (event) => {
        event.notification.close();
        const caminho = equipe ? '/admin' : '/portal';
        const destino = new URL(caminho, self.location.origin).href;
        event.waitUntil((async () => {
            const janelas = await self.clients.matchAll({ type: 'window' });
            const janela = janelas.find((item) => new URL(item.url).pathname === caminho);
            if (janela && await janela.focus().catch(() => null)) return;
            await self.clients.openWindow(destino);
        })());
    });
}

self.addEventListener('message', (event) => {
    if (event.data?.tipo === 'R4_ATUALIZAR_WORKER') event.waitUntil(self.skipWaiting());
});
