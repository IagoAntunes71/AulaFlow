'use client';

import { motion, useReducedMotion } from "motion/react";
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Camera, ChevronRight, Lock } from 'lucide-react';
import { GitHubStarButton } from '@/components/CommunityButtons';

const interacao = 'transition-all duration-200 ease-out active:scale-[0.98] motion-reduce:transition-none';
export const avisoNomePortal = 'Para corrigir o nome, fale com o atendimento da equipe R4.';

export function NomeBloqueadoPortal({ nome, rotulo, classe }: { nome: string; rotulo: string; classe: string }) {
  return <label className="grid gap-1 text-sm">
    {rotulo}
    <span className="relative block">
      <Lock size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sky-500" />
      <input readOnly value={nome} className={`w-full rounded-xl border py-2 pl-9 pr-3 ${classe}`} />
    </span>
    <small className="text-xs opacity-80">{avisoNomePortal}</small>
  </label>;
}

export function useFotosPortal(telefone: string) {
  const chave = telefone ? 'r4-fotos-perfil-' + telefone : '';
  const [dados, setDados] = useState<{ chave: string; fotos: Record<string, string> }>({ chave: '', fotos: {} });

  useEffect(() => {
    let fotos: Record<string, string> = {};
    if (chave) {
      try { fotos = JSON.parse(localStorage.getItem(chave) || '{}') || {}; } catch {}
    }
    setDados({ chave, fotos });
  }, [chave]);

  function salvar(id: string, foto: string) {
    if (!chave) return;
    const fotos = { ...(JSON.parse(localStorage.getItem(chave) || '{}') ?? {}), [id]: foto };
    localStorage.setItem(chave, JSON.stringify(fotos));
    setDados({ chave, fotos });
  }

  return { fotos: dados.chave === chave ? dados.fotos : {}, salvar };
}

export function AvatarPortal({ nome, foto, classe }: { nome: string; foto?: string; classe: string }) {
  const iniciais = nome.trim().split(/\s+/).slice(0, 2).map((parte) => parte[0]).join('').toUpperCase();
  return <span aria-hidden="true" className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-sky-500/15 font-bold text-sky-600 ${classe}`}>
    {foto ? <Image src={foto} alt="" fill unoptimized className="object-cover" /> : iniciais}
  </span>;
}

export function FotoEditavelPortal({ nome, foto, salvar, grande = false }: { nome: string; foto?: string; salvar: (foto: string) => void; grande?: boolean }) {
  const reduzir = useReducedMotion();
  const arquivo = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  async function carregar(imagem: File) {
    setErro('');
    setCarregando(true);
    try {
      if (!/^image\/(jpeg|png|webp|avif|heic|heif)$/.test(imagem.type) || imagem.size > 15 * 1024 * 1024) {
        throw new Error('Escolha uma foto de até 15 MB.');
      }
      const bitmap = await createImageBitmap(imagem);
      try {
        const tela = document.createElement('canvas');
        tela.width = tela.height = 256;
        const ctx = tela.getContext('2d');
        if (!ctx) throw new Error('Não foi possível preparar a foto.');
        const lado = Math.min(bitmap.width, bitmap.height);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 256, 256);
        ctx.drawImage(bitmap, (bitmap.width - lado) / 2, (bitmap.height - lado) / 2, lado, lado, 0, 0, 256, 256);
        salvar(tela.toDataURL('image/jpeg', 0.83));
      } finally { bitmap.close(); }
    } catch {
      setErro('Não foi possível salvar a foto. Tente uma imagem JPG ou PNG menor.');
    } finally { setCarregando(false); }
  }

  return <div className="inline-flex max-w-full flex-col items-center gap-1" onClick={(evento) => evento.stopPropagation()}>
    <div className="relative">
      <AvatarPortal nome={nome} foto={foto} classe={grande ? 'size-24 border-[3px] border-[var(--editorial-surface)] ring-2 ring-[var(--editorial-accent)]/25 bg-[var(--editorial-raised)] shadow-md text-3xl' : 'size-12 text-sm'} />
      <input ref={arquivo} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif" className="hidden"
        onChange={(evento) => {
          const imagem = evento.currentTarget.files?.[0];
          evento.currentTarget.value = '';
          if (imagem) void carregar(imagem);
        }} />
      <motion.button whileTap={reduzir ? undefined : { scale: 0.92 }} type="button" aria-label={`Alterar foto de ${nome}`} disabled={carregando}
        className={`absolute -bottom-1 -right-1 grid place-items-center rounded-full border border-white/60 bg-[#38BDF8] text-slate-950 hover:brightness-110 hover:shadow-md ${grande ? 'size-9' : 'size-7'} ${interacao}`}
        onClick={() => arquivo.current?.click()}><Camera size={grande ? 17 : 13} aria-hidden="true" /></motion.button>
    </div>
    {erro && <small role="status" className="max-w-32 text-xs">{erro}</small>}
  </div>;
}

export function ConfirmacaoNomePortal({ escuro, voltar, confirmar }: { escuro: boolean; voltar: () => void; confirmar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const elemento = dialogo.current;
    elemento?.showModal();
    return () => elemento?.close();
  }, []);
  return <dialog ref={dialogo} aria-labelledby="portal-confirmar-nome" onCancel={(evento) => { evento.preventDefault(); voltar(); }}
    className={`m-auto w-[calc(100%_-_2rem)] max-w-md rounded-2xl border border-slate-500/25 p-5 shadow-xl transition-all duration-300 starting:scale-95 starting:opacity-0 motion-reduce:transition-none backdrop:bg-slate-950/65 backdrop:backdrop-blur-sm ${escuro ? 'bg-[#151E32] text-slate-100' : 'bg-white text-slate-900'}`}>
    <h2 id="portal-confirmar-nome" className="mb-2 flex items-center gap-2 font-bold"><Lock size={17} /> Confirmar cadastro</h2>
    <p className="text-sm">Atenção: após concluir o cadastro, não será possível alterar o nome pelo aplicativo. Qualquer correção deverá ser solicitada diretamente ao atendimento da equipe R4. Deseja confirmar o cadastro?</p>
    <div className="mt-4 flex flex-wrap justify-end gap-2">
      <button type="button" autoFocus onClick={voltar} className={`rounded-xl border border-slate-500/30 px-3 py-2 text-sm hover:bg-sky-500/10 ${interacao}`}>Voltar e revisar</button>
      <button type="button" onClick={confirmar} className={`rounded-xl bg-[#38BDF8] px-3 py-2 text-sm font-bold text-slate-950 hover:brightness-110 hover:shadow-md ${interacao}`}>Confirmar cadastro</button>
    </div>
  </dialog>;
}

export function OpcoesPerfilPortal({ opcoes, escuro }: {
  opcoes: { titulo: string; subtitulo: string; Icone: typeof Lock; acao: () => void; sair?: boolean }[];
  escuro: boolean;
}) {
  const reduzir = useReducedMotion();
  const instagram = process.env.NEXT_PUBLIC_R4_INSTAGRAM_URL?.trim();
  return <>
    <section className={`r4-painel overflow-hidden rounded-2xl border ${escuro ? 'bg-[#151E32]' : 'bg-white'}`}>
      {opcoes.map(({ titulo, subtitulo, Icone, acao, sair }) => (
        <motion.button whileTap={reduzir ? undefined : "pressionado"} variants={{ pressionado: { scale: 0.98 } }} key={titulo} type="button" onClick={acao}
          className={`group relative flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors [@media(hover:hover)]:hover:bg-sky-500/5 [&:not(:last-child)]:after:pointer-events-none [&:not(:last-child)]:after:absolute [&:not(:last-child)]:after:bottom-0 [&:not(:last-child)]:after:left-16 [&:not(:last-child)]:after:right-4 [&:not(:last-child)]:after:h-px [&:not(:last-child)]:after:bg-[var(--editorial-line)] ${sair ? (escuro ? 'text-rose-300' : 'text-rose-700') : ''}`}>
          <span className={`grid size-9 shrink-0 place-items-center rounded-full ${sair ? 'bg-rose-500/10' : 'bg-sky-500/10 text-sky-600'}`}><Icone strokeWidth={1.5} size={17} aria-hidden="true" /></span>
          <span className="min-w-0 flex-1"><strong className="block text-sm">{titulo}</strong><small className="block text-xs opacity-80">{subtitulo}</small></span>
          <motion.span variants={{ pressionado: { x: 2 } }} className="motion-safe:transition-transform [@media(hover:hover)]:group-hover:translate-x-0.5"><ChevronRight strokeWidth={1.5} size={16} aria-hidden="true" /></motion.span>
        </motion.button>
      ))}
    </section>
    <footer className="grid justify-items-center gap-3 px-2 pb-6 text-center">
      {instagram && <motion.a whileTap={reduzir ? undefined : { scale: 0.97 }} href={instagram} target="_blank" rel="noopener noreferrer"
        className={`inline-flex min-h-11 items-center gap-2 rounded-full border border-sky-300/25 bg-[#131A26] shadow-[inset_0_1px_0_rgba(255,255,255,.12)] px-4 text-sm font-bold text-white`}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"
             fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg> Siga nosso Instagram
      </motion.a>}
      <motion.div whileTap={reduzir ? undefined : { scale: 0.97 }}><GitHubStarButton href="https://github.com/IagoAntunes71/AulaFlow" /></motion.div>
      <p className="max-w-[32ch] text-xs leading-relaxed opacity-75">(Ajude a manter o app funcionando com apenas um clique gratuito)</p>
    </footer>
  </>;
}
