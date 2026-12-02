'use client';

import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Wallet } from 'lucide-react';
import { acaoPortal } from './NavegacaoPortal';

export type CodigoBloqueio = 'SALDO_INSUFICIENTE' | 'CONFIRMACAO_PENDENTE';

export default function BloqueioAgendamentoPortal({ codigo, escuro, fechar, navegar }: {
  codigo: CodigoBloqueio; escuro: boolean; fechar: () => void; navegar: (aba: 'carteira' | 'agenda') => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [visivel, mostrar] = useState(false);
  const destino = useRef<(() => void) | null>(null);
  const pendente = codigo === 'CONFIRMACAO_PENDENTE';
  const numero = process.env.NEXT_PUBLIC_R4_WHATSAPP?.replace(/\D/g, '');
  const Icone = pendente ? MessageCircle : Wallet;

  useEffect(() => {
    const elemento = dialogo.current;
    elemento?.showModal();
    elemento?.getBoundingClientRect();
    const quadro = requestAnimationFrame(() => mostrar(true));
    return () => { cancelAnimationFrame(quadro); elemento?.close(); };
  }, []);

  useEffect(() => {
    if (visivel || !destino.current) return;
    const timer = window.setTimeout(() => destino.current?.(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300);
    return () => clearTimeout(timer);
  }, [visivel]);

  function sair(acao = fechar) {
    if (destino.current) return;
    destino.current = acao;
    mostrar(false);
    if (!visivel) acao();
  }

  return <dialog ref={dialogo} aria-labelledby="titulo-bloqueio-agendamento"
    className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none bg-transparent p-4 backdrop:bg-transparent"
    onCancel={(e) => { e.preventDefault(); sair(); }}>
    <div aria-hidden="true" onClick={() => sair()} className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 motion-reduce:transition-none ${visivel ? 'opacity-100' : 'opacity-0'}`} />
    <div className="pointer-events-none relative grid min-h-full place-items-center">
      <section className={`pointer-events-auto grid w-full max-w-md gap-4 rounded-3xl border border-slate-500/30 p-5 shadow-2xl transition-all duration-300 ease-out motion-reduce:transition-none ${visivel ? 'scale-100 opacity-100' : 'scale-95 opacity-0'} ${escuro ? 'bg-[#151E32] text-slate-100' : 'bg-white text-slate-900'}`}>
        <span className={`grid size-12 place-items-center rounded-full ${pendente ? 'bg-emerald-500/15 text-emerald-600' : 'bg-amber-500/15 text-amber-600'}`}><Icone size={25} aria-hidden="true" /></span>
        <h2 id="titulo-bloqueio-agendamento" className="text-lg font-bold">{pendente ? 'Confirme sua Aula Anterior no WhatsApp' : 'Créditos Insuficientes para Agendar'}</h2>
        <p className="text-sm leading-relaxed">{pendente
          ? 'Você acabou de agendar uma aula que ainda está aguardando confirmação. Responda à mensagem no seu WhatsApp (confirmando ou cancelando a aula) para liberar um novo agendamento.'
          : 'Você não possui créditos disponíveis na sua carteira no momento. Para agendar novas aulas, adquira um pacote de créditos primeiro.'}</p>
        <div className="grid gap-2">
          {pendente ? <>
            <a href={numero ? `https://wa.me/${numero}` : 'whatsapp://'} target="_blank" rel="noopener noreferrer" className={acaoPortal + ' bg-[#38BDF8] text-center text-slate-950 hover:brightness-110'}>Abrir WhatsApp</a>
            <button type="button" className={acaoPortal} onClick={() => sair(() => navegar('agenda'))}>Ver na Agenda</button>
          </> : <button type="button" className={acaoPortal + ' bg-[#38BDF8] text-slate-950 hover:brightness-110'}
            onClick={() => sair(() => navegar('carteira'))}>Ir para a Carteira</button>}
          <button type="button" className={acaoPortal} onClick={() => sair()}>{pendente ? 'Entendi' : 'Fechar'}</button>
        </div>
      </section>
    </div>
  </dialog>;
}
