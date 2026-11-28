'use client';

import { useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Bell, FileText, MessageSquare, X, Zap } from 'lucide-react';
import {
    EVENTOS_WHATSAPP, TITULOS_MODELO, VARIAVEIS_MODELO, renderizarModelo, validarModelo,
    type EventoWhatsApp, type ModeloWhatsApp,
} from '@/lib/modelos-whatsapp';

const icones = { confirmacao: MessageSquare, lembrete: Bell, evolucao: FileText };
const gatilhos = {
    confirmacao: 'Ao agendar pelo Portal · confirmação com botões',
    lembrete: 'Antes da aula · WhatsApp',
    evolucao: 'Ao salvar a evolução · WhatsApp',
};
const status = { padrao: 'Fluxo atual', piloto: 'Em teste', ativo: 'Texto do painel' };
const borda = 'border border-[var(--r4-borda)]';
const botao = 'inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-150 ease-out active:scale-[0.98] disabled:opacity-50';
const principal = botao + ' r4-acao hover:brightness-110 hover:shadow-md';
const campo = borda + ' w-full rounded-lg bg-[var(--r4-painel)] p-2.5 text-sm transition-all duration-150 focus:ring-2 focus:ring-sky-500/30';

export default function AutomacoesWhatsAppR4({ className }: { className: string }) {
    const dialogo = useRef<HTMLDialogElement>(null);
    const editor = useRef<HTMLTextAreaElement>(null);
    const [modelos, setModelos] = useState<Record<EventoWhatsApp, ModeloWhatsApp> | null>(null);
    const [evento, setEvento] = useState<EventoWhatsApp | null>(null);
    const [rascunho, setRascunho] = useState<ModeloWhatsApp | null>(null);
    const [ocupado, setOcupado] = useState(false);
    const [erro, setErro] = useState('');
    const [aviso, setAviso] = useState('');

    async function carregar() {
        setOcupado(true);
        setErro('');
        try {
            const res = await fetch('/api/admin/automacoes-whatsapp', { cache: 'no-store' });
            const dados = await res.json();
            if (!res.ok) throw new Error(dados.error);
            setModelos(dados);
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Falha ao carregar.');
        } finally {
            setOcupado(false);
        }
    }

    async function salvar() {
        if (!evento || !rascunho || ocupado) return;
        const problema = validarModelo(evento, rascunho);
        if (problema) { setErro(problema); return; }
        setOcupado(true);
        setErro('');
        setAviso('');
        try {
            const res = await fetch('/api/admin/automacoes-whatsapp', {
                method: 'PUT', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ evento, config: rascunho }),
            });
            const dados = await res.json();
            if (!res.ok) throw new Error(dados.error);
            setModelos((atual) => atual && { ...atual, [evento]: dados });
            setRascunho(dados);
            setAviso('Automação salva.');
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Falha ao salvar.');
        } finally {
            setOcupado(false);
        }
    }

    function inserir(chave: string) {
        if (!rascunho || !editor.current) return;
        const { selectionStart, selectionEnd } = editor.current;
        const token = '{{' + chave + '}}';
        setRascunho({ ...rascunho, modelo: rascunho.modelo.slice(0, selectionStart) + token + rascunho.modelo.slice(selectionEnd) });
        requestAnimationFrame(() => {
            editor.current?.focus();
            editor.current?.setSelectionRange(selectionStart + token.length, selectionStart + token.length);
        });
    }

    return <>
        <button type="button" className={className + ' text-left transition-all duration-200 active:scale-[0.98] hover:-translate-y-0.5 hover:shadow-md hover:border-sky-500/40'}
            onClick={() => { setEvento(null); setAviso(''); dialogo.current?.showModal(); void carregar(); }}>
            <span className="flex w-full items-center justify-between"><Zap size={20} /><ArrowUpRight size={16} /></span>
            <strong>Automações</strong>
            <small>Mensagens de confirmação, lembrete e evolução</small>
        </button>
        <dialog ref={dialogo} aria-labelledby="automacoes-r4-titulo"
            onCancel={(e) => { if (ocupado) e.preventDefault(); }}
            className={borda + ' fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%_-_2rem)] max-w-5xl overflow-auto rounded-2xl bg-[var(--r4-painel)] text-[var(--r4-leitura)] shadow-2xl backdrop:bg-slate-950/65 transition-all duration-150 ease-out open:scale-100 open:opacity-100 starting:open:scale-95 starting:open:opacity-0'}>
            <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-[var(--r4-borda)] bg-[var(--r4-painel)] px-4 py-3 sm:px-6">
                {evento && <button type="button" aria-label="Voltar às automações" className={botao} disabled={ocupado}
                    onClick={() => { setEvento(null); setErro(''); setAviso(''); }}><ArrowLeft size={18} /></button>}
                <h2 id="automacoes-r4-titulo" className="flex-1 text-lg font-semibold">{evento ? TITULOS_MODELO[evento] : 'Automações de WhatsApp'}</h2>
                <button type="button" aria-label="Fechar" className={botao} disabled={ocupado} onClick={() => dialogo.current?.close()}><X size={18} /></button>
            </header>

            <div className="space-y-4 p-4 sm:p-6">
                {erro && <p role="alert" className="rounded-lg bg-rose-500/10 p-3 text-sm">{erro}</p>}
                {aviso && <p role="status" className="rounded-lg bg-emerald-500/10 p-3 text-sm">{aviso}</p>}
                {!evento && (ocupado ? <p role="status">Carregando automações…</p> : modelos ? (
                    <div className="grid gap-3 sm:grid-cols-3">{EVENTOS_WHATSAPP.map((chave) => {
                        const Icone = icones[chave];
                        const config = modelos[chave];
                        return <button type="button" key={chave}
                            className={borda + ' space-y-2 rounded-xl p-4 text-left transition-all duration-200 ease-out active:scale-[0.98] hover:-translate-y-0.5 hover:shadow-md hover:border-sky-500/40'}
                            onClick={() => { setEvento(chave); setRascunho(config); setErro(''); }}>
                            <span className="flex items-center justify-between gap-2">
                                <span className="rounded-lg bg-sky-500/10 p-2"><Icone size={18} /></span>
                                <span className="rounded-full bg-sky-500/10 px-2 py-1 text-xs">{config.pausado ? 'Automático pausado' : status[config.modo]}</span>
                            </span>
                            <strong className="block text-sm">{TITULOS_MODELO[chave]}</strong>
                            <span className="block text-xs">{gatilhos[chave]}</span>
                            <span className="line-clamp-2 text-xs opacity-75">{config.modelo}</span>
                        </button>;
                    })}</div>
                ) : <button className={principal} type="button" onClick={() => void carregar()}>Tentar novamente</button>)}

                {evento && rascunho && (
                    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void salvar(); }}>
                        <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
                            <div className="space-y-2">
                                <label htmlFor="r4-modelo-texto" className="text-sm font-semibold">Modelo da mensagem</label>
                                <div className="flex flex-wrap gap-1.5">
                                    {Object.keys(VARIAVEIS_MODELO).filter((chave) => chave !== 'evolucao' || evento === 'evolucao').map((chave) => (
                                        <button type="button" key={chave} onClick={() => inserir(chave)}
                                            className={borda + ' rounded-md px-2 py-1 text-xs transition-colors duration-200 ease-in-out hover:bg-sky-500/10 active:scale-[0.98]'}>{chave}</button>
                                    ))}
                                </div>
                                <textarea id="r4-modelo-texto" ref={editor} rows={9} maxLength={4000} className={campo}
                                    value={rascunho.modelo} onChange={(e) => setRascunho({ ...rascunho, modelo: e.target.value })} />
                            </div>
                            <section aria-label="Prévia da mensagem" className={borda + ' rounded-xl bg-sky-500/5 p-4'}>
                                <h3 className="mb-3 text-xs font-semibold">Prévia com dados fictícios</h3>
                                <p className="whitespace-pre-wrap break-words rounded-xl rounded-tl-sm bg-emerald-500/10 p-3 text-sm">
                                    {renderizarModelo(rascunho.modelo, VARIAVEIS_MODELO).split(/(\*[^*\n]+\*)/).map((parte, i) => (
                                        i % 2 ? <strong key={i}>{parte.slice(1, -1)}</strong> : parte
                                    ))}
                                </p>
                                {evento === 'confirmacao' && <p className="mt-3 text-xs">Confirmar · Cancelar</p>}
                            </section>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <label className="space-y-1 text-sm font-semibold">Modo do texto
                                <select className={campo} value={rascunho.modo}
                                    onChange={(e) => setRascunho({ ...rascunho, modo: e.target.value as ModeloWhatsApp['modo'] })}>
                                    <option value="padrao">Fluxo atual</option>
                                    <option value="piloto">Testar com um número</option>
                                    <option value="ativo">Usar texto do painel</option>
                                </select>
                            </label>
                            {rascunho.modo === 'piloto' && <label className="space-y-1 text-sm font-semibold">WhatsApp de teste
                                <input type="tel" className={campo} value={rascunho.telefone_piloto}
                                    onChange={(e) => setRascunho({ ...rascunho, telefone_piloto: e.target.value })} />
                            </label>}
                            {evento === 'lembrete' && <>
                                <label className="space-y-1 text-sm font-semibold">Horas de antecedência
                                    <input type="number" min={2} max={168} className={campo} value={rascunho.antecedencia}
                                        onChange={(e) => setRascunho({ ...rascunho, antecedencia: Number(e.target.value) })} />
                                </label>
                                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rascunho.pausado}
                                    onChange={(e) => setRascunho({ ...rascunho, pausado: e.target.checked })} />Pausar lembretes automáticos</label>
                            </>}
                        </div>
                        {evento === 'confirmacao' && <p className="text-xs">Aplica-se à integração com botões do DataCrazy. O modo de teste exige um agendamento real para o número informado.</p>}
                        {evento === 'lembrete' && <p className="text-xs">A pausa e a antecedência valem para todo o envio automático. Durante o teste de texto, mantenha 24 horas e a pausa desmarcada.</p>}
                        <div className="flex justify-end border-t border-[var(--r4-borda)] pt-4">
                            <button className={principal} type="submit" disabled={ocupado}>{ocupado ? 'Salvando…' : 'Salvar automação'}</button>
                        </div>
                    </form>
                )}
            </div>
        </dialog>
    </>;
}
