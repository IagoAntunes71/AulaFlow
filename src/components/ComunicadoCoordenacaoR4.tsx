'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import LogoR4 from './LogoR4';

export type Comunicado = { id: string; titulo: string; mensagem: string; imagem?: boolean | null };

export default function ComunicadoCoordenacaoR4({ aviso, confirmar, erro }: {
    aviso: Comunicado; confirmar: () => Promise<void>; erro?: string;
}) {
    const dialogo = useRef<HTMLDialogElement>(null);
    const enviando = useRef(false);
    const [ocupado, setOcupado] = useState(false);
    const titulo = useId();
    useEffect(() => {
        const elemento = dialogo.current;
        if (elemento && !elemento.open) elemento.showModal();
        return () => elemento?.close();
    }, []);

    async function fechar() {
        if (enviando.current) return;
        enviando.current = true;
        setOcupado(true);
        try { await confirmar(); }
        finally { enviando.current = false; setOcupado(false); }
    }

    return <dialog ref={dialogo} aria-labelledby={titulo}
        onCancel={e => { e.preventDefault(); void fechar(); }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-3xl border-2 border-[#38BDF8] bg-[#151E32] px-6 py-7 text-white shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-md motion-safe:transition-[opacity,scale] motion-safe:duration-300 motion-safe:starting:opacity-0 motion-safe:starting:scale-95">
        <button type="button" aria-label="Fechar comunicado" disabled={ocupado} onClick={() => void fechar()}
            className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white/10 transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-[#38BDF8]">
            <X size={18} aria-hidden="true" />
        </button>
        <div className="grid justify-items-center gap-4 text-center">
            <div className="[&_img]:size-16"><LogoR4 compacto /></div>
            <p className="text-lg font-black text-[#C85A32]">COMUNICADO DA COORDENAÇÃO</p>
            <h2 id={titulo} className="w-full break-words text-xl font-bold text-white">{aviso.titulo}</h2>
            {aviso.imagem ? <a href={'/api/avisos-coordenacao/imagem?id=' + encodeURIComponent(aviso.id)}
                target="_blank" rel="noopener" aria-label="Abrir arte do comunicado em tamanho completo"
                className="block w-full overflow-hidden rounded-xl focus-visible:ring-2 focus-visible:ring-sky-400 motion-safe:transition-opacity hover:opacity-90">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={'/api/avisos-coordenacao/imagem?id=' + encodeURIComponent(aviso.id)}
                    alt={aviso.titulo} className="h-auto w-full" />
            </a> : <p className="w-full whitespace-pre-line break-words text-sm leading-relaxed text-slate-200">{aviso.mensagem}</p>}
            {erro && <p role="alert" className="text-sm text-slate-200">{erro}</p>}
            <button type="button" autoFocus disabled={ocupado} onClick={() => void fechar()}
                className="mt-2 rounded-full bg-[#38BDF8] px-8 py-2.5 font-semibold text-[#0B0F19] transition-all duration-150 hover:brightness-110 motion-safe:active:scale-[0.98] disabled:opacity-60">
                {ocupado ? 'Registrando…' : 'Entendi'}
            </button>
        </div>
    </dialog>;
}
