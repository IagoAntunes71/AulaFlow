'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';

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

    return <dialog ref={dialogo} aria-labelledby={imagem ? undefined : titulo}
        aria-label={imagem ? 'Comunicado da coordenação com imagem' : undefined}
        onCancel={e => { e.preventDefault(); void fechar(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-sm overflow-hidden rounded-2xl border-0 bg-white text-slate-900 shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-xs motion-safe:transition-[opacity,scale] motion-safe:duration-300 motion-safe:starting:opacity-0 motion-safe:starting:scale-[0.98]">
        <div className={'max-h-[calc(100dvh-2rem)] overflow-y-auto ' + (imagem ? '' : 'p-5')}>
            <div className={imagem ? 'relative' : 'flex items-center justify-between'}>
                {imagem ? <a href={imagem} target="_blank" rel="noopener"
                    aria-label="Abrir arte do comunicado em tamanho completo"
                    className="block focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-slate-600">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={imagem} alt="Arte do comunicado da coordenação"
                        className="block max-h-[72vh] w-full bg-slate-50 object-contain" />
                </a> : <span className="inline-flex items-center rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
                    Coordenação
                </span>}
                <button type="button" aria-label="Fechar comunicado" disabled={ocupado} onClick={() => void fechar()}
                    className={'flex size-8 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 motion-safe:transition-colors disabled:opacity-60 ' +
                        (imagem ? 'absolute right-3 top-3 bg-black/50 text-white backdrop-blur-md hover:bg-black/70' :
                            'text-slate-400 hover:bg-slate-100 hover:text-slate-700')}>
                    <X size={18} aria-hidden="true" />
                </button>
            </div>
            {!imagem && <div className="text-left">
                <h2 id={titulo} className="mt-3 break-words text-lg font-bold leading-snug text-slate-900">{tituloAviso}</h2>
                <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-slate-600">{aviso.mensagem}</p>
            </div>}
            <footer className={imagem ? 'border-t border-slate-100 bg-white p-3' : 'mt-5'}>
                {erro && <p role="alert" className="mb-2 text-sm text-slate-700">{erro}</p>}
                <button type="button" autoFocus disabled={ocupado} onClick={() => void fechar()}
                    className="h-11 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 motion-safe:transition-[background-color,scale] motion-safe:active:scale-[0.99] disabled:opacity-60">
                    {ocupado ? 'Registrando…' : 'Entendi'}
                </button>
            </footer>
        </div>
    </dialog>;
}
