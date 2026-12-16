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

    const tituloAviso = aviso.titulo.trim();
    const imagem = aviso.imagem ? '/api/avisos-coordenacao/imagem?id=' + encodeURIComponent(aviso.id) : null;

    return <dialog ref={dialogo} aria-labelledby={titulo}
        onCancel={e => { e.preventDefault(); void fechar(); }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-white/12 bg-[#0F172A] text-white shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm motion-safe:transition-[opacity,scale] motion-safe:duration-300 motion-safe:starting:opacity-0 motion-safe:starting:scale-[0.98]">
        <header className="flex items-center justify-between px-4 pb-2 pt-4">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-300">
                <span aria-hidden="true" className="[&_img]:size-4 [&_svg]:size-4"><LogoR4 compacto /></span>
                Coordenação
            </span>
            <button type="button" aria-label="Fechar comunicado" disabled={ocupado} onClick={() => void fechar()}
                className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-sky-400 motion-safe:transition-colors disabled:opacity-60">
                <X size={18} aria-hidden="true" />
            </button>
        </header>
        {imagem ? <div className="px-4">
            <a href={imagem} target="_blank" rel="noopener" aria-label="Abrir arte do comunicado em tamanho completo"
                className="block rounded-xl focus-visible:ring-2 focus-visible:ring-sky-400 motion-safe:transition-opacity hover:opacity-90">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imagem} alt={tituloAviso || 'Arte do comunicado da coordenação'}
                    className="max-h-[62vh] w-full rounded-xl bg-black/20 object-contain" />
            </a>
            <h2 id={titulo} className={tituloAviso ? 'mt-3 break-words text-left text-base font-semibold text-white' : 'sr-only'}>
                {tituloAviso || 'Comunicado da coordenação com imagem'}
            </h2>
        </div> : <div className="px-5 py-3 text-left">
            <h2 id={titulo} className="break-words text-lg font-bold leading-snug text-white sm:text-xl">{tituloAviso}</h2>
            <p className="mt-2.5 whitespace-pre-line break-words text-sm leading-relaxed text-slate-300 sm:text-base">{aviso.mensagem}</p>
        </div>}
        {erro && <p role="alert" className="px-4 pt-2 text-sm text-slate-300">{erro}</p>}
        <footer className="px-4 pb-4 pt-2">
            <button type="button" autoFocus disabled={ocupado} onClick={() => void fechar()}
                className="h-11 w-full rounded-xl bg-sky-500 text-sm font-semibold text-slate-950 hover:bg-sky-400 focus-visible:ring-2 focus-visible:ring-white motion-safe:transition-[background-color,scale] motion-safe:active:scale-[0.99] disabled:opacity-60">
                {ocupado ? 'Registrando…' : 'Entendi'}
            </button>
        </footer>
    </dialog>;
}
