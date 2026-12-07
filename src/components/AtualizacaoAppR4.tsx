'use client';

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowUp, Rocket } from 'lucide-react';
import { createPortal } from 'react-dom';
import { ModalCarteira } from './portal/ModalCarteira';

export default function AtualizacaoAppR4({ versao }: { versao?: string }) {
    const reduzir = useReducedMotion();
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
    const escuro = document.querySelector("[data-tema]")?.getAttribute("data-tema") === "escuro";
    if (!/^\/admin(?:\/|$)/.test(window.location.pathname)) {
        return <ModalCarteira titulo="Nova versão disponível" escuro fechar={() => adiar(nova)} ocupado={ocupado} rotuloFechar="Depois">
            <p className="text-sm">Atualize para carregar a versão mais recente do AulaFlow.</p>
            <button type="button" disabled={ocupado} onClick={() => void atualizar()}
                className="rounded-xl bg-sky-400 px-4 py-3 font-semibold text-slate-950 disabled:opacity-50">
                {ocupado ? 'Atualizando…' : 'Atualizar agora'}
            </button>
        </ModalCarteira>;
    }
    return createPortal(<div className="fixed inset-0 z-[1000] grid place-items-center overflow-auto bg-black/55 p-4 backdrop-blur-[8px]">
        <motion.section role="dialog" aria-modal="true" aria-labelledby="r4-versao-titulo"
            initial={reduzir ? false : { opacity: 0, scale: .95, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={reduzir ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 30 }}
            className={`w-full max-w-md overflow-hidden rounded-3xl text-center shadow-2xl ${escuro ? 'bg-[#151e32] text-slate-100' : 'bg-white text-slate-900'}`}>
            <div aria-hidden="true" className="relative grid h-40 place-items-center bg-linear-to-br from-sky-500/25 to-emerald-500/15">
                <svg viewBox="0 0 200 100" className="absolute h-28 w-56 text-sky-500/50"><ellipse cx="100" cy="55" rx="80" ry="22" transform="rotate(-18 100 55)" fill="none" stroke="currentColor" /></svg>
                <span className="grid size-16 place-items-center rounded-full bg-blue-700 text-white"><ArrowUp size={32} /></span>
                <motion.span animate={reduzir ? undefined : { y: [-4, 4, -4] }} transition={{ repeat: Infinity, duration: 3.5 }}
                    className="absolute left-[65%] top-8 text-sky-500"><Rocket size={38} /></motion.span>
            </div>
            <div className="grid gap-3 p-6">
                <h2 id="r4-versao-titulo" className="text-xl font-bold">Nova versão disponível!</h2>
                <p className="text-sm opacity-80">Atualize o sistema para carregar as melhorias mais recentes do AulaFlow.</p>
                <motion.button type="button" disabled={ocupado} whileTap={reduzir ? undefined : { scale: .97 }} onClick={() => void atualizar()}
                    className="rounded-full bg-blue-700 px-4 py-3 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60">{ocupado ? 'Atualizando…' : 'Atualizar agora'}</motion.button>
                <button type="button" disabled={ocupado} onClick={() => adiar(nova)} className="rounded-full p-2 text-sm focus-visible:outline-2">Depois</button>
            </div>
        </motion.section>
    </div>, document.body);
}
