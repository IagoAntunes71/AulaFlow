'use client';

import { useEffect, useState } from 'react';
import { ModalCarteira } from './portal/ModalCarteira';

export default function AtualizacaoAppR4({ versao }: { versao?: string }) {
    const [nova, definirNova] = useState('');
    const [adiada, adiar] = useState('');
    const [ocupado, ocupar] = useState(false);

    useEffect(() => {
        if (!versao) return;
        const controle = new AbortController();
        let consultando = false;
        async function consultar() {
            if (document.hidden || consultando) return;
            consultando = true;
            try {
                const resposta = await fetch('/api/versao-app', { cache: 'no-store', signal: controle.signal });
                if (!resposta.ok) return;
                const dados = await resposta.json();
                if (!controle.signal.aborted && typeof dados.versao === 'string') {
                    definirNova(dados.versao === versao ? '' : dados.versao);
                }
            } catch {} finally { consultando = false; }
        }
        const timer = window.setInterval(consultar, 30000);
        document.addEventListener('visibilitychange', consultar);
        window.addEventListener('pageshow', consultar);
        void consultar();
        return () => {
            controle.abort();
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', consultar);
            window.removeEventListener('pageshow', consultar);
        };
    }, [versao]);

    async function atualizar() {
        ocupar(true);
        try {
            const registro = await navigator.serviceWorker?.getRegistration();
            if (registro) {
                await registro.update();
                const worker = registro.waiting ?? registro.installing;
                if (worker) await new Promise<void>((resolver) => {
                    function concluir() {
                        clearTimeout(timer);
                        worker?.removeEventListener('statechange', verificar);
                        resolver();
                    }
                    function verificar() {
                        if (worker?.state === 'installed') worker.postMessage({ tipo: 'R4_ATUALIZAR_WORKER' });
                        if (worker?.state === 'activated' || worker?.state === 'redundant') concluir();
                    }
                    const timer = window.setTimeout(concluir, 3000);
                    worker.addEventListener('statechange', verificar);
                    verificar();
                });
            }
        } catch {} finally { window.location.reload(); }
    }

    if (!nova || nova === adiada) return null;
    return <ModalCarteira titulo="Nova versão disponível" escuro fechar={() => adiar(nova)}
        ocupado={ocupado} rotuloFechar="Depois">
        <p className="text-sm">Atualize para carregar a versão mais recente do AulaFlow.</p>
        <button type="button" disabled={ocupado} onClick={() => void atualizar()}
            className="rounded-xl bg-sky-400 px-4 py-3 font-semibold text-slate-950 transition-all duration-150 ease-out hover:brightness-110 hover:shadow-md active:scale-[0.98] disabled:opacity-50">
            {ocupado ? 'Atualizando…' : 'Atualizar agora'}
        </button>
    </ModalCarteira>;
}
