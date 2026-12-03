self.addEventListener('push', (evento) => {
    let dados;
    try { dados = evento.data.json(); } catch { return; }
    evento.waitUntil(self.registration.showNotification(dados.title, { body: dados.body, tag: dados.tag, icon: '/logo-r4.png' }));
});
self.addEventListener('notificationclick', (evento) => {
    evento.notification.close();
    evento.waitUntil((async () => {
        const janelas = await self.clients.matchAll({type:'window',includeUncontrolled:true});
        const portal = janelas.find((janela) => new URL(janela.url).pathname === '/');
        if (portal) await portal.focus();
        else await self.clients.openWindow('/');
    })());
});
