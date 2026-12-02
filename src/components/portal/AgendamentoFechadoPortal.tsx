import { CalendarClock } from 'lucide-react';

interface Props {
  escuro: boolean;
  aluno: string;
  titulo: string;
  horario?: string;
  aviso?: string;
}

const WHATSAPP_SECRETARIA = process.env.NEXT_PUBLIC_R4_WHATSAPP?.replace(/\D/g, '');

export default function AgendamentoFechadoPortal({ escuro, aluno, titulo, horario, aviso }: Props) {
  const mensagem = `Olá! Gostaria de agendar uma aula para o(a) aluno(a) ${aluno.trim()}.`;
  const link = WHATSAPP_SECRETARIA ? `https://wa.me/${WHATSAPP_SECRETARIA}?text=${encodeURIComponent(mensagem)}` : null;

  return (
    <div className="flex min-h-[calc(100dvh_-_240px)] flex-col items-center justify-center py-4">
      <section className={`flex w-full max-w-lg flex-col items-center gap-4 rounded-3xl border px-5 py-7 text-center shadow-sm transition-all duration-200 ease-out starting:translate-y-1 starting:opacity-0 motion-reduce:transition-none ${escuro ? 'border-slate-800 bg-[#151E32] text-slate-100' : 'border-slate-200 bg-white text-slate-900'}`}>
        <p className={`rounded-full bg-sky-500/10 px-3 py-1.5 text-xs font-semibold ${escuro ? 'text-sky-300' : 'text-sky-800'}`}>
          {horario?.trim() || 'Secretaria Online • Seg a Sex, 08h às 18h'}
        </p>
        <span className={`grid size-14 place-items-center rounded-full bg-sky-500/15 ${escuro ? 'text-[#38BDF8]' : 'text-sky-700'}`}>
          <CalendarClock size={26} aria-hidden="true" />
        </span>
        <h2 className="text-lg font-bold leading-tight">{titulo}</h2>
        <p className={`whitespace-pre-line text-sm leading-relaxed ${escuro ? 'text-slate-300' : 'text-slate-600'}`}>
          {aviso?.trim() || 'O agendamento online está temporariamente pausado pela coordenação. Para marcar sua aula agora, fale direto com a nossa secretaria pelo WhatsApp (segunda a sexta, das 08:00 às 18:00).'}
        </p>
        {link && (
          <a href={link} target="_blank" rel="noopener noreferrer"
            className="inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-full border border-emerald-200/50 bg-[#25D366] px-3 py-1.5 text-center text-sm font-bold text-white [text-shadow:0_1px_2px_#064e3b] transition-all duration-200 ease-out hover:border-white hover:shadow-[0_0_18px_rgba(37,211,102,0.5)] active:scale-[0.98] active:border-white active:shadow-[0_0_18px_rgba(37,211,102,0.5)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-500 motion-reduce:transition-none">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white text-[#25D366]">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="size-[18px]">
                <path d="M12 2a9.8 9.8 0 0 0-8.5 14.7L2 22l5.4-1.4A9.8 9.8 0 1 0 12 2zm0 17.9a8.1 8.1 0 0 1-4.1-1.1l-.3-.2-3.2.8.9-3.1-.2-.3A8.1 8.1 0 1 1 12 19.9zm4.5-6.1c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.6.2-.2.2-.6.7-.7.8-.1.2-.3.2-.5.1-1.4-.7-2.4-1.3-3.4-3-.2-.3.2-.5.7-1.1.1-.2 0-.3 0-.4l-.7-1.7c-.2-.4-.3-.4-.5-.4h-.5c-.2 0-.5.1-.7.3-.2.2-.8.8-.8 1.9 0 1.2.8 2.3.9 2.4.1.2 1.7 2.6 4.1 3.7 1.5.6 2.1.7 2.8.6.4-.1 1.4-.6 1.6-1.2.2-.6.2-1 .1-1.1z" />
              </svg>
            </span>
            Marcar aula pelo WhatsApp
          </a>
        )}
      </section>
    </div>
  );
}
