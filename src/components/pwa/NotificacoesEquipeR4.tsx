'use client';

import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { Bell, X } from 'lucide-react';

async function inscricaoEquipe() {
    if (!('serviceWorker' in navigator)) return null;
    const registro = await navigator.serviceWorker.getRegistration('/admin');
    if (registro && new URL(registro.scope).pathname === '/admin') {
        return await registro.pushManager?.getSubscription();
    }
    return null;
}

async function chamadaPush(dados: object) {
    const res = await fetch('/api/admin/push', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados),
    });
    const resposta = await res.json();
    if (!res.ok) throw new Error(resposta.error || 'Não foi possível configurar as notificações.');
    return resposta;
}

export async function desativarPushEquipe() {
    const inscricao = await inscricaoEquipe();
    if (!inscricao) return;
    try {
        await chamadaPush({ acao: 'desativar', endpoint: inscricao.endpoint });
    } finally {
        await inscricao.unsubscribe();
    }
}

const botao = 'rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-150 ease-out active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-sky-500/50 disabled:opacity-60';

export default function NotificacoesEquipeR4({ convidarNoLogin, refSino }: { convidarNoLogin: boolean; refSino?: RefObject<HTMLButtonElement | null> }) {
    const [ativo, setAtivo] = useState(false);
    const [ocupado, setOcupado] = useState(false);
    const [mensagem, setMensagem] = useState('');
    const [disponivel, setDisponivel] = useState<boolean | null>(null);
    const dialogo = useRef<HTMLDialogElement>(null);
    const sinoInterno = useRef<HTMLButtonElement>(null);
    const sino = refSino ?? sinoInterno;
    const conviteExibido = useRef(false);
    const titulo = useId();
    const descricao = useId();

    function abrir() {
        conviteExibido.current = true;
        if (dialogo.current && !dialogo.current.open) dialogo.current.showModal();
    }

    useEffect(() => {
        let vigente = true;

        async function consultar() {
            const suportaPush = 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;
            const sub = suportaPush && Notification.permission === 'granted'
                ? await inscricaoEquipe().catch(() => null) : null;
            const status = sub ? await chamadaPush({ acao: 'status', endpoint: sub.endpoint }).catch(() => null) : null;
            if (!vigente) return;
            setDisponivel(suportaPush);
            setAtivo(status?.ativo === true);
            if (convidarNoLogin && !status?.ativo && !conviteExibido.current) abrir();
        }

        void consultar();
        return () => { vigente = false; };
    }, [convidarNoLogin]);

    async function executar(acao: 'ativar' | 'desativar' | 'teste') {
        setOcupado(true);
        setMensagem('');
        try {
            if (acao === 'desativar') {
                await desativarPushEquipe();
                setAtivo(false);
                setMensagem('Notificações desativadas neste aparelho.');
                return;
            }
            if (acao === 'teste') {
                const sub = await inscricaoEquipe();
                if (!sub) throw new Error('Ative primeiro as notificações neste aparelho.');
                await chamadaPush({ acao, endpoint: sub.endpoint });
                setMensagem('Teste aceito pelo serviço de notificações. Confira o celular.');
                return;
            }
            const permissao = await Notification.requestPermission();
            if (permissao !== 'granted') throw new Error('Permita as notificações nas configurações do aparelho.');
            const registro = await navigator.serviceWorker.getRegistration('/admin');
            if (!registro?.active || new URL(registro.scope).pathname !== '/admin') {
                throw new Error('Feche e reabra o R4 Equipe instalado antes de ativar.');
            }
            const res = await fetch('/api/admin/push', { cache: 'no-store' });
            const { chave, error } = await res.json();
            if (!res.ok) throw new Error(error);
            const chaveBinaria = Uint8Array.from(atob(chave.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
            let sub = await registro.pushManager.getSubscription();
            const chaveAtual = sub?.options.applicationServerKey;
            if (sub && chaveAtual && new Uint8Array(chaveAtual).some((b, i) => b !== chaveBinaria[i])) {
                await desativarPushEquipe();
                sub = null;
            }
            sub ??= await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveBinaria });
            await chamadaPush({ acao, ...sub.toJSON() });
            setAtivo(true);
            setMensagem('Notificações ativadas neste aparelho.');
        } catch (erro) {
            if (acao === 'teste' && !await inscricaoEquipe().catch(() => null)) setAtivo(false);
            setMensagem(erro instanceof Error ? erro.message : 'Erro ao configurar notificações.');
        } finally {
            setOcupado(false);
        }
    }

    return <>
        <button type="button" ref={sino} aria-label="Notificações da agenda" aria-haspopup="dialog"
            className="grid size-9 shrink-0 place-items-center rounded-full border border-[var(--r4-borda)] bg-[var(--r4-painel)] text-[var(--r4-principal)] transition-all duration-150 ease-out hover:brightness-110 hover:shadow-md active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-sky-500/50"
            onClick={abrir}><Bell size={17} aria-hidden="true" /></button>

        <dialog ref={dialogo} aria-labelledby={titulo} aria-describedby={descricao}
            className="r4-painel fixed inset-0 m-auto max-h-[85dvh] w-[min(420px,calc(100%_-_2rem))] overflow-y-auto rounded-2xl border border-[var(--r4-borda)] p-5 shadow-xl backdrop:bg-black/50 motion-safe:transition-[opacity,scale] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:scale-95 motion-safe:starting:opacity-0"
            onCancel={(e) => { if (ocupado) e.preventDefault(); }}
            onClose={() => { setMensagem(''); if (sino.current?.getClientRects().length) sino.current.focus(); }}>
            <div className="mb-3 flex items-center gap-3">
                <span className="r4-painel-secundario grid size-10 shrink-0 place-items-center rounded-xl">
                    <Bell size={20} aria-hidden="true" />
                </span>
                <h2 id={titulo} className="min-w-0 flex-1 text-lg font-bold" tabIndex={-1} autoFocus>
                    {ativo ? 'Notificações da agenda' : 'Ativar notificações da agenda?'}
                </h2>
                {ativo && <button type="button" aria-label="Fechar notificações" disabled={ocupado}
                    className={botao + ' grid size-11 shrink-0 place-items-center hover:bg-[var(--r4-base)]'}
                    onClick={() => dialogo.current?.close()}><X size={18} aria-hidden="true" /></button>}
            </div>
            <p id={descricao} className="mb-4 text-sm">
                {ativo ? 'Os avisos da agenda estão ativados neste aparelho.' : 'Receba avisos da sua agenda neste aparelho, mesmo quando o R4 Equipe estiver fechado.'}
            </p>
            {disponivel === false && <p className="r4-painel-secundario mb-4 rounded-lg p-3 text-sm">
                No iPhone, abra o R4 Equipe pelo ícone instalado na Tela de Início. Em outros aparelhos, use um navegador com suporte a notificações.
            </p>}
            {mensagem && <p role="status" className="mb-4 text-sm">{mensagem}</p>}
            <div className="grid gap-2">
                {disponivel && <button type="button" className={botao + ' r4-acao min-h-11 w-full hover:brightness-110 hover:shadow-md'}
                    disabled={ocupado} onClick={() => void executar(ativo ? 'teste' : 'ativar')}>
                    {ocupado ? 'Aguarde…' : ativo ? 'Enviar teste' : 'Ativar notificações'}
                </button>}
                {ativo
                    ? <button type="button" className={botao + ' min-h-11 w-full text-rose-700 hover:bg-rose-500/10 [[data-tema=escuro]_&]:text-rose-300'}
                        disabled={ocupado} onClick={() => void executar('desativar')}>Desativar neste aparelho</button>
                    : <button type="button" className={botao + ' min-h-11 w-full border border-[var(--r4-borda)] hover:bg-[var(--r4-base)]'}
                        disabled={ocupado} onClick={() => dialogo.current?.close()}>Agora não</button>}
            </div>
        </dialog>
    </>;
}
