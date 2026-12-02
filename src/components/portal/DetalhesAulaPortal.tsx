'use client';

import { useEffect, useRef } from 'react';
import AvatarProfessor from '@/components/agendamento/AvatarProfessor';
import { BadgeCheck, Calendar, MessageCircle, Clock, MapPin, Route, Video, X } from 'lucide-react';

// Substitua a busca pelo link oficial de cada unidade quando o ponto exato estiver disponível.
const MAPAS_UNIDADES: Record<string, string> = {
  itaigara: 'https://www.google.com/maps/search/?api=1&query=R4+Ensina+Itaigara+Salvador',
  graca: 'https://www.google.com/maps/search/?api=1&query=R4+Ensina+Gra%C3%A7a+Salvador',
  horto: 'https://www.google.com/maps/search/?api=1&query=R4+Ensina+Horto+Florestal+Salvador',
  alphaville: 'https://www.google.com/maps/search/?api=1&query=R4+Ensina+Alphaville+Salvador',
  imbui: 'https://www.google.com/maps/search/?api=1&query=R4+Ensina+Imbu%C3%AD+Salvador',
};

interface Props {
  escuro: boolean;
  confirmacao?: {
    professor: string;
    whatsappEnviado?: boolean;
    linkWhatsApp?: string | null;
  };
  fechar: () => void;
  aula: {
    data: string;
    data_formatada: string;
    hora_inicio?: string;
    hora_fim?: string;
    horario: string;
    unidade_nome: string;
    modalidade?: string;
    materia: string;
    aluno_nome: string;
  };
}

export default function DetalhesAulaPortal({ aula, escuro, fechar, confirmacao }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const elemento = dialogo.current;
    elemento?.showModal();
    return () => elemento?.close();
  }, []);

  const unidade = aula.unidade_nome.trim();
  const online = /^online\b/i.test(aula.modalidade?.trim() || '') || /\bonline\b/i.test(unidade);
  const chave = unidade.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/^unidade\s+/, '').replace(/^horto florestal$/, 'horto');
  const mapa = Object.hasOwn(MAPAS_UNIDADES, chave) ? MAPAS_UNIDADES[chave] : undefined;
  const horarios = aula.horario.match(/\d{2}:\d{2}/g);
  const inicio = aula.hora_inicio?.slice(0, 5) || horarios?.[0] || '—';
  const fim = aula.hora_fim?.slice(0, 5) || horarios?.[1] || '—';
  const data = new Date(aula.data.slice(0, 10) + 'T12:00:00Z');
  const dataCompleta = Number.isNaN(data.getTime()) ? aula.data_formatada :
    new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
      .formatToParts(data).filter(({ type }) => type !== 'literal')
      .map(({ value }) => value.replace(/\.$/, '')).join(' ');
  const informacoes = [
    { rotulo: 'Data da Aula', valor: dataCompleta, Icone: Calendar },
    { rotulo: 'Horário', valor: inicio + ' às ' + fim, Icone: Clock },
    { rotulo: 'Local da Aula', valor: online ? 'Online' : unidade, Icone: MapPin },
  ];

  return (
    <dialog
      ref={dialogo}
      aria-labelledby="detalhes-aula-titulo"
      onCancel={(evento) => { evento.preventDefault(); fechar(); }}
      onClick={(evento) => { if (evento.target === evento.currentTarget) fechar(); }}
      className={`m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md scale-100 overflow-y-auto rounded-3xl border p-0 opacity-100 shadow-xl transition-all duration-300 ease-out starting:scale-95 starting:opacity-0 motion-reduce:transition-none backdrop:bg-slate-950/65 backdrop:backdrop-blur-sm ${escuro ? 'border-slate-700 bg-[#151E32] text-slate-100' : 'border-slate-200 bg-white text-slate-900'}`}
    >
      {confirmacao && (
        <div className="flex items-start gap-3 bg-gradient-to-br from-emerald-800 to-emerald-950 px-5 py-4 text-white">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15">
            <MessageCircle size={21} aria-hidden="true" />
          </span>
          <div>
            <p className="font-bold">Aula Agendada com Sucesso!</p>
            <p className="mt-1 text-sm text-emerald-50">
              {confirmacao.whatsappEnviado === true
                ? 'Enviamos uma mensagem no seu WhatsApp — responda por lá para confirmar a aula.'
                : 'O envio pelo WhatsApp ficou indisponível. Fale com a secretaria para confirmar a aula.'}
            </p>
            {confirmacao.whatsappEnviado === true && <p className="mt-2 rounded-lg bg-black/20 p-2 text-sm font-semibold">
              Atenção: você só poderá agendar uma próxima aula após confirmar ou cancelar esta aula pela mensagem enviada no seu WhatsApp.
            </p>}
          </div>
        </div>
      )}
      <div className="space-y-4 p-5">
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 id="detalhes-aula-titulo" className="text-lg font-bold">Detalhes da Aula</h2>
            <p className={`text-sm ${escuro ? 'text-slate-300' : 'text-slate-600'}`}>{aula.materia} · {aula.aluno_nome}</p>
          </div>
          <button type="button" aria-label="Fechar detalhes" onClick={fechar}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-sky-500/10 transition-all duration-150 ease-out hover:bg-sky-500/20 active:scale-[0.98]">
            <X aria-hidden="true" size={19} />
          </button>
        </header>
        <dl className="divide-y divide-slate-500/20 rounded-2xl border border-slate-500/20 px-3">
          {informacoes.map(({ rotulo, valor, Icone }) => (
            <div key={rotulo} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-3">
              <dt className={`col-start-1 row-start-2 text-xs ${escuro ? 'text-slate-300' : 'text-slate-600'}`}>{rotulo}</dt>
              <dd className="col-start-1 row-start-1 text-sm font-semibold">{valor}</dd>
              <Icone aria-hidden="true" size={18} className="col-start-2 row-span-2 row-start-1 text-sky-600 dark:text-sky-400" />
            </div>
          ))}
        </dl>
        {confirmacao && (
          <div className="flex items-center gap-3 rounded-2xl border border-sky-500/20 bg-sky-500/10 p-3">
            <span className="shrink-0 [&>span]:size-10"><AvatarProfessor nome={confirmacao.professor} /></span>
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-bold">{confirmacao.professor}</p>
              <p className={`text-xs ${escuro ? 'text-slate-300' : 'text-slate-600'}`}>Professor(a) • {aula.materia}</p>
            </div>
            <BadgeCheck size={20} aria-hidden="true" className={escuro ? 'shrink-0 text-sky-400' : 'shrink-0 text-sky-700'} />
          </div>
        )}
        {online ? (
          <p className="flex items-center gap-2 rounded-xl bg-sky-500/10 p-3 text-sm font-medium">
            <Video aria-hidden="true" size={18} /> Aula Online (link enviado pela equipe)
          </p>
        ) : mapa ? (
          <a href={mapa} target="_blank" rel="noopener noreferrer"
            className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 text-center text-sm font-bold transition-all duration-150 ease-out hover:brightness-110 hover:shadow-md active:scale-[0.98] ${escuro ? 'bg-[#38BDF8] text-slate-950' : 'bg-sky-700 text-white'}`}>
            <Route aria-hidden="true" size={18} /> Abrir localização da unidade
          </a>
        ) : null}
        {confirmacao && (
          <div className="grid gap-2">
            {confirmacao.linkWhatsApp && (
              <a href={confirmacao.linkWhatsApp} target="_blank" rel="noopener noreferrer"
                className="rounded-xl border border-sky-500/25 px-3 py-2.5 text-center text-sm font-semibold transition-all duration-150 ease-out hover:bg-sky-500/10 active:scale-[0.98]">
                Enviar Comprovante no WhatsApp R4
              </a>
            )}
            <button type="button" onClick={fechar}
              className="min-h-10 rounded-xl text-sm font-semibold transition-all duration-150 ease-out hover:bg-sky-500/10 active:scale-[0.98]">
              Fechar
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
