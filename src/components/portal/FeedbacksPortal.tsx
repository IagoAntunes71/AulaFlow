'use client';
import { useEffect, useRef, useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import { acaoPortal } from './NavegacaoPortal';

type Feedback = { id: string; data: string; horario: string | null; aluno: string; materia: string; professor: string | null; texto: string };

export default function FeedbacksPortal({ alvo, escuro, voltar, selecionar }: {
    alvo: string | null; escuro: boolean; voltar: () => void; selecionar: (id: string) => void;
}) {
    const [lista, listar] = useState<Feedback[] | null>(null);
    const [erro, avisar] = useState('');
    const [tentativa, tentar] = useState(0);
    const titulo = useRef<HTMLHeadingElement>(null);
    const aula = lista?.find((item) => item.id === alvo);
    const superficie = escuro ? 'bg-[#151E32]' : 'bg-white';

    useEffect(() => {
        const controle = new AbortController();
        void (async () => {
            try {
                const res = await fetch('/api/cliente/feedbacks', { signal: controle.signal, cache: 'no-store' });
                const dados = await res.json();
                if (!res.ok) throw new Error(dados.error);
                if (!controle.signal.aborted) listar(dados.feedbacks);
            } catch {
                if (!controle.signal.aborted) avisar('Não foi possível carregar os feedbacks.');
            }
        })();
        return () => controle.abort();
    }, [tentativa]);

    useEffect(() => { if (aula) titulo.current?.focus(); }, [aula]);

    return <section className="grid gap-3" aria-label="Feedbacks das aulas">
        <h2 className="text-lg font-bold">Feedbacks</h2>
        {erro && <div role="alert" className="grid gap-2"><p>{erro}</p><button type="button" className={acaoPortal}
            onClick={() => { avisar(''); tentar((n) => n + 1); }}>Tentar novamente</button></div>}
        {!lista && !erro && <p role="status">Carregando feedbacks…</p>}
        {alvo && lista ? <>
            <button type="button" className={acaoPortal + ' justify-self-start'} onClick={voltar}>Voltar aos feedbacks</button>
            {aula ? <article className={`grid gap-3 rounded-2xl border border-slate-500/25 p-4 transition-all duration-200 starting:translate-y-1 starting:opacity-0 motion-reduce:transition-none ${superficie}`}>
                <h3 ref={titulo} tabIndex={-1} className="font-bold">{aula.materia} · {aula.aluno}</h3>
                <p className="text-sm opacity-80">{aula.data.split('-').reverse().join('/')} {aula.horario}{aula.professor ? ' · ' + aula.professor : ''}</p>
                <h4 className="text-sm font-semibold">Registro do professor</h4>
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{aula.texto}</p>
            </article> : <p>Este feedback está indisponível.</p>}
        </> : lista && (lista.length ? <ul className="grid gap-2">{lista.map((item) => <li key={item.id}>
            <button type="button" onClick={() => selecionar(item.id)} className={`${acaoPortal} flex w-full items-start gap-3 text-left ${superficie}`}>
                <MessageSquareText size={18} className="mt-1 shrink-0 text-[#0284C7]" aria-hidden="true" />
                <span><strong className="block">{item.materia} · {item.aluno}</strong>
                    <span className="text-xs opacity-80">{item.data.split('-').reverse().join('/')} {item.horario}</span></span>
            </button>
        </li>)}</ul> : <p>Nenhum feedback disponível.</p>)}
    </section>;
}
