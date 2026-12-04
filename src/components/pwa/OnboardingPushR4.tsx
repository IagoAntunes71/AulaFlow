'use client';

import { useEffect, useId, useRef } from 'react';
import LogoR4 from '../LogoR4';

export default function OnboardingPushR4({ escuro, ocupado, mensagem, ativar, adiar, adiarDuranteAtivacao = false }: {
    escuro: boolean; ocupado: boolean; mensagem: string; ativar: () => void; adiar: () => void; adiarDuranteAtivacao?: boolean;
}) {
    const dialogo = useRef<HTMLDialogElement>(null);
    const titulo = useId();
    useEffect(() => {
        const el = dialogo.current;
        if (el && !el.open) el.showModal();
        return () => el?.close();
    }, []);

    return <dialog ref={dialogo} aria-labelledby={titulo}
        onCancel={e => { e.preventDefault(); if (!ocupado || adiarDuranteAtivacao) adiar(); }}
        className={`m-auto max-h-[100dvh] w-full max-w-lg overflow-y-auto p-0 backdrop:bg-black/65 backdrop:backdrop-blur-sm sm:rounded-3xl motion-safe:transition-[opacity,scale] motion-safe:duration-300 motion-safe:ease-out motion-safe:starting:opacity-0 motion-safe:starting:scale-95 ${escuro ? 'bg-[#0B0F19] text-slate-100' : 'bg-white text-slate-900'}`}>
        <div className="grid min-h-[100dvh] content-center gap-6 px-6 py-10 sm:min-h-0 sm:gap-8">
            <div aria-hidden="true" className="relative mx-auto h-52 w-full max-w-xs overflow-hidden px-4 [mask-image:linear-gradient(black_76%,transparent)]">
                <div className={`h-72 rounded-[2.6rem] border-[6px] border-slate-900 px-4 pt-4 shadow-md ${escuro ? 'bg-[#151E32]' : 'bg-sky-50'}`}>
                    <div className="mx-auto h-4 w-16 rounded-full bg-slate-950" />
                    <div className={`mt-6 rounded-2xl p-3 shadow-lg ${escuro ? 'bg-slate-700 text-white' : 'bg-white text-slate-800'}`}>
                        <div className="mb-2 flex items-center gap-2 text-xs [&_img]:size-6"><LogoR4 compacto />
                            <strong>R4 Ensina</strong><span className="ml-auto">Agora</span>
                        </div>
                        <strong className="text-sm">📚 Sua aula começa em breve!</strong>
                        <p className="mt-1 text-xs opacity-85">Receba lembretes de horários e comunicados da coordenação.</p>
                    </div>
                </div>
            </div>
            <div className="grid gap-3 text-center">
                <h2 id={titulo} className="text-3xl font-bold tracking-tight">Não perca nada</h2>
                <p className="text-sm leading-relaxed opacity-85 sm:text-base">Receba lembretes das próximas aulas, atualizações de horários e comunicados importantes da R4 Ensina.</p>
                {mensagem && <p role="status" className="rounded-xl bg-sky-500/10 p-3 text-sm">{mensagem}</p>}
            </div>
            <div className="grid gap-3">
                <button type="button" disabled={ocupado} onClick={ativar}
                    className="rounded-full bg-[#38BDF8] px-5 py-3 font-semibold text-[#0B0F19] transition-all duration-150 hover:brightness-110 motion-safe:active:scale-[0.98] disabled:opacity-60">
                    {ocupado ? 'Ativando…' : 'Ativar notificações'}
                </button>
                <button type="button" disabled={ocupado && !adiarDuranteAtivacao} onClick={adiar}
                    className="rounded-full px-5 py-2.5 text-sm font-semibold transition-colors duration-150 hover:bg-sky-500/10 motion-safe:active:scale-[0.98]">Agora não</button>
            </div>
        </div>
    </dialog>;
}
