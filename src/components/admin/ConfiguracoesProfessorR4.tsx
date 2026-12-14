'use client';

import { InlineLoadingState } from '@/components/ui/ModuleLoadingState';
import { useEffect, useState, type FormEvent } from 'react';
import { Bell, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { preferenciasPadrao, preferenciasProfessor, type PreferenciaProfessor } from '@/lib/preferencias-professor';

const rota = '/api/admin/perfis/meu-professor';
const movimento = 'transition-all duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none';
const primario = `inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--perfil-acao)] px-4 text-sm font-bold text-[var(--perfil-acao-texto)] hover:brightness-110 hover:shadow-md disabled:opacity-60 ${movimento}`;

export function PreferenciasProfessorR4({ abrirPush }: { abrirPush?: () => void }) {
    const [preferencias, setPreferencias] = useState<typeof preferenciasPadrao | null>(null);
    const [pendente, setPendente] = useState<PreferenciaProfessor | null>(null);
    const [aviso, setAviso] = useState('');
    const [tentativa, setTentativa] = useState(0);

    useEffect(() => {
        const pedido = new AbortController();
        async function carregar() {
            try {
                const resp = await fetch(rota + '/preferencias', { signal: pedido.signal, cache: 'no-store' });
                const dados = await resp.json();
                if (!resp.ok) throw new Error(dados.error);
                if (!pedido.signal.aborted) setPreferencias(dados.preferencias);
            } catch (erro) {
                if (!pedido.signal.aborted) setAviso(erro instanceof Error ? erro.message : 'Não foi possível carregar as preferências.');
            }
        }
        void carregar();
        return () => pedido.abort();
    }, [tentativa]);

    async function alternar(chave: PreferenciaProfessor) {
        if (!preferencias || pendente) return;
        setPendente(chave);
        setAviso('');
        try {
            const resp = await fetch(rota + '/preferencias', {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ chave, ativo: !preferencias[chave] }),
            });
            const dados = await resp.json();
            if (!resp.ok) throw new Error(dados.error);
            setPreferencias(dados.preferencias);
        } catch (erro) {
            setAviso(erro instanceof Error ? erro.message : 'Não foi possível salvar a preferência.');
        } finally {
            setPendente(null);
        }
    }

    return <div className="grid gap-5">
        <p className="text-sm leading-relaxed text-[var(--muted)]">Escolha quais avisos quer receber. Para receber no celular, ative as notificações neste aparelho.</p>
        {abrirPush && <button type="button" onClick={abrirPush}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--linha)] bg-[var(--perfil-card)] px-3 text-sm font-semibold text-[var(--perfil-destaque)] hover:brightness-110 ${movimento}`}>
            <Bell size={16} aria-hidden="true" /> Ativar notificações neste aparelho
        </button>}
        {preferencias ? <ul className="divide-y divide-[var(--linha)] overflow-hidden rounded-2xl border border-[var(--linha)] bg-[var(--perfil-card)]">
            {(Object.keys(preferenciasProfessor) as PreferenciaProfessor[]).map((chave) => <li key={chave}>
                <button type="button" role="switch" aria-checked={preferencias[chave]} aria-label={preferenciasProfessor[chave].rotulo}
                    aria-describedby={`push-prof-${chave}`} aria-busy={pendente === chave || undefined}
                    aria-disabled={pendente !== null} onClick={() => void alternar(chave)}
                    className="group flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-200 ease-in-out hover:bg-sky-500/5 motion-reduce:transition-none">
                    <span><strong className="block text-sm">{preferenciasProfessor[chave].rotulo}</strong>
                        <small id={`push-prof-${chave}`} className="mt-0.5 block text-xs leading-relaxed text-[var(--muted)]">{preferenciasProfessor[chave].descricao}</small>
                    </span>
                    <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-slate-500 transition-colors duration-200 ease-in-out group-aria-checked:bg-[var(--perfil-acao)]">
                        <span className="absolute top-1 left-1 size-4 rounded-full bg-white shadow-sm transition-transform duration-150 ease-out group-active:scale-90 group-aria-checked:translate-x-5 group-aria-checked:bg-[var(--perfil-acao-texto)] motion-reduce:transition-none" />
                    </span>
                </button>
            </li>)}
        </ul> : !aviso && <InlineLoadingState title="Carregando preferências…" />}
        {aviso && <p role="alert" className="text-sm text-[var(--perfil-perigo)]">{aviso} {!preferencias && <button type="button" className="underline" onClick={() => {
            setAviso('');
            setTentativa((valor) => valor + 1);
        }}>Tentar novamente</button>}</p>}
    </div>;
}

const camposSenha = [
    { nome: 'atual', rotulo: 'Senha atual' },
    { nome: 'nova', rotulo: 'Nova senha' },
    { nome: 'confirmacao', rotulo: 'Confirmar nova senha' },
] as const;

type CampoSenha = (typeof camposSenha)[number]['nome'];

export function SenhaProfessorR4() {
    const [visiveis, setVisiveis] = useState<Partial<Record<CampoSenha, boolean>>>({});
    const [enviando, setEnviando] = useState(false);
    const [aviso, setAviso] = useState<{ texto: string; erro?: boolean } | null>(null);

    async function atualizar(evento: FormEvent<HTMLFormElement>) {
        evento.preventDefault();
        if (enviando) return;
        const form = evento.currentTarget;
        const campos = new FormData(form);
        if (campos.get('nova') !== campos.get('confirmacao')) {
            setAviso({ texto: 'A confirmação precisa ser igual à nova senha.', erro: true });
            return;
        }
        setAviso(null);
        setEnviando(true);
        try {
            const resp = await fetch(rota + '/senha', {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(Object.fromEntries(campos)),
            });
            const dados = await resp.json();
            if (!resp.ok) throw new Error(dados.error);
            form.reset();
            setVisiveis({});
            setAviso({ texto: 'Senha atualizada.' });
        } catch (erro) {
            setAviso({ texto: erro instanceof Error ? erro.message : 'Não foi possível atualizar a senha.', erro: true });
        } finally {
            setEnviando(false);
        }
    }

    return <form onSubmit={atualizar} className="grid gap-5">
        <fieldset disabled={enviando} className="grid min-w-0 gap-4">
            {camposSenha.map(({ nome, rotulo }) => <div key={nome} className="grid gap-1.5">
                <label htmlFor={`professor-senha-${nome}`} className="text-sm font-semibold">{rotulo}</label>
                <div className="relative">
                    <input name={nome} id={`professor-senha-${nome}`} type={visiveis[nome] ? 'text' : 'password'}
                        required minLength={nome === 'atual' ? undefined : 6} maxLength={256}
                        autoComplete={nome === 'atual' ? 'current-password' : 'new-password'}
                        className="min-h-12 w-full rounded-2xl border border-[var(--linha)] bg-[var(--perfil-card)] px-3 pr-14 text-base transition-all duration-150 focus:ring-2 focus:ring-sky-500/30" />
                    <button type="button" aria-label={`${visiveis[nome] ? 'Ocultar' : 'Mostrar'} ${rotulo.toLowerCase()}`}
                        onClick={() => setVisiveis({ ...visiveis, [nome]: !visiveis[nome] })}
                        className={`absolute inset-y-0 right-1 grid w-11 place-items-center rounded-xl text-[var(--perfil-destaque)] hover:bg-sky-500/10 ${movimento}`}>
                        {visiveis[nome] ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                    </button>
                </div>
            </div>)}
        </fieldset>
        <p className="text-sm text-[var(--muted)]">Use uma senha diferente da atual, com pelo menos 6 caracteres.</p>
        <button type="submit" disabled={enviando} className={primario}>
            <ShieldCheck size={17} aria-hidden="true" /> {enviando ? 'Atualizando…' : 'Atualizar Senha'}
        </button>
        {aviso && <p role={aviso.erro ? 'alert' : 'status'} className={`text-sm ${aviso.erro ? 'text-[var(--perfil-perigo)]' : 'text-[var(--perfil-destaque)]'}`}>{aviso.texto}</p>}
    </form>;
}
