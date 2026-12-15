const INTERVALO_AGENDA_MS = 45_000;

export function iniciarPollingVisivel(atualizar: () => void) {
    let timer: number | undefined;

    function parar() {
        if (timer !== undefined) window.clearInterval(timer);
        timer = undefined;
    }

    function iniciar() {
        if (document.visibilityState !== 'visible' || timer !== undefined) return;
        timer = window.setInterval(() => {
            if (document.visibilityState === 'visible') atualizar();
        }, INTERVALO_AGENDA_MS);
    }

    function sincronizar() {
        if (document.visibilityState !== 'visible') {
            parar();
        } else if (timer === undefined) {
            iniciar();
            atualizar();
        }
    }

    iniciar();
    document.addEventListener('visibilitychange', sincronizar);
    return () => {
        parar();
        document.removeEventListener('visibilitychange', sincronizar);
    };
}
