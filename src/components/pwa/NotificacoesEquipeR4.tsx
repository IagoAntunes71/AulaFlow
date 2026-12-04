'use client';

import { useEffect, useRef, useState } from 'react';
import CentralNotificacoes from '@/components/portal/CentralNotificacoes';
import OnboardingPushR4 from './OnboardingPushR4';
import { Bell } from 'lucide-react';

async function comPrazo<T>(operacao: Promise<T>, etapa: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([operacao, new Promise<never>((_, rejeitar) => {
            timer = setTimeout(() => rejeitar(new Error(etapa + ' demorou demais. Tente novamente.')), 12000);
        })]);
    } finally {
        clearTimeout(timer);
    }
}

async function registroEquipe() {
    const registro = await comPrazo(navigator.serviceWorker.register('/r4-sw.js', {
        scope: '/admin', updateViaCache: 'none',
    }), 'O registro do R4 Equipe');
    for (let tentativa = 0; tentativa < 24; tentativa++) {
        if (registro.active?.state === 'activated') return registro;
        await new Promise(resolve => setTimeout(resolve, 250));
    }
    throw new Error('O serviço do R4 Equipe ainda está iniciando. Tente novamente.');
}

async function inscricaoEquipe() {
    if (!('serviceWorker' in navigator)) return null;
    const registro = await navigator.serviceWorker.getRegistration('/admin');
    if (registro && new URL(registro.scope).pathname.replace(/\/$/, '') === '/admin') {
        return await registro.pushManager?.getSubscription();
    }
    return null;
}

async function chamadaPush(dados: object) {
    const res = await fetch('/api/admin/push', {
        signal: AbortSignal.timeout(12000),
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

export default function NotificacoesEquipeR4({ escuro, refSino, atualizarAtivo, refAtivar }: {
    escuro: boolean;
    refSino?: React.RefObject<HTMLButtonElement | null>;
    atualizarAtivo: (ativo: boolean | null) => void;
    refAtivar: React.RefObject<(() => void) | null>;
}) {
    const [ativo, setAtivo] = useState<boolean | null>(null);
    const [ocupado, setOcupado] = useState(false);
    const [mensagem, setMensagem] = useState('');
    const [adiado, setAdiado] = useState(false);
    const emAtivacao = useRef(false);

    useEffect(() => { atualizarAtivo(ativo); return () => atualizarAtivo(null); }, [ativo, atualizarAtivo]);
    useEffect(() => {
        let vigente = true;
        async function consultar() {
            if (emAtivacao.current) return;
            const sub = typeof Notification !== 'undefined' && Notification.permission === 'granted'
                ? await comPrazo(inscricaoEquipe(), 'A consulta da inscrição').catch(() => null) : null;
            const status = sub ? await chamadaPush({ acao: 'status', endpoint: sub.endpoint }).catch(() => null) : null;
            if (vigente && !emAtivacao.current) setAtivo(status?.ativo === true);
        }
        void consultar();
        window.addEventListener('focus', consultar);
        return () => { vigente = false; window.removeEventListener('focus', consultar); };
    }, []);

    async function executar() {
        if (emAtivacao.current) return;
        emAtivacao.current = true;
        setOcupado(true);
        setMensagem('');
        try {
            if (!('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) {
                throw new Error('No iPhone, abra o R4 Equipe pelo ícone instalado na Tela de Início. Em outros aparelhos, use um navegador compatível.');
            }
            const permissao = Notification.permission === 'default'
                ? await comPrazo(Notification.requestPermission(), 'A permissão do aparelho')
                : Notification.permission;
            if (permissao !== 'granted') throw new Error('Permita as notificações nas configurações do aparelho.');
            const registro = await registroEquipe();
            const res = await fetch('/api/admin/push', { cache: 'no-store', signal: AbortSignal.timeout(12000) });
            const { chave, error } = await res.json();
            if (!res.ok || typeof chave !== 'string' || !chave) throw new Error(error || 'O envio de notificações da equipe ainda não foi configurado.');
            const chaveBinaria = Uint8Array.from(atob(chave.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
            let sub = await comPrazo(registro.pushManager.getSubscription(), 'A consulta da inscrição');
            const chaveAtual = sub?.options.applicationServerKey;
            if (sub && chaveAtual && (chaveAtual.byteLength !== chaveBinaria.byteLength || new Uint8Array(chaveAtual).some((b, i) => b !== chaveBinaria[i]))) {
                await comPrazo(sub.unsubscribe(), 'A atualização da inscrição');
                sub = null;
            }
            sub ??= await comPrazo(registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveBinaria }), 'A inscrição no serviço de notificações');
            await chamadaPush({ acao: 'ativar', ...sub.toJSON() });
            setAtivo(true);
            setMensagem('Notificações ativadas neste aparelho.');
        } catch (erro) {
            setMensagem(erro instanceof Error ? erro.message : 'Erro ao configurar notificações.');
        } finally {
            emAtivacao.current = false;
            setOcupado(false);
        }
    }

    useEffect(() => {
        refAtivar.current = () => { void executar(); };
        return () => { refAtivar.current = null; };
    });

    const onboarding = ativo === false && !adiado;
    return <>
        <CentralNotificacoes professor escuro={escuro} refSino={refSino}
            lembretePush={ativo === false && <div className="mb-2 grid gap-2 rounded-xl bg-sky-500/10 p-2">
                <button type="button" disabled={ocupado} className={botao + ' flex items-center gap-2 hover:bg-sky-500/10'}
                    onClick={() => void executar()}><Bell size={16} aria-hidden="true" /> Ativar notificações neste aparelho</button>
            </div>} />
        {onboarding && <OnboardingPushR4 adiarDuranteAtivacao escuro={escuro} ocupado={ocupado} mensagem={mensagem}
            ativar={() => void executar()} adiar={() => setAdiado(true)} />}
        {!onboarding && mensagem && !ativo && <p role="status" className="fixed inset-x-4 bottom-24 z-40 mx-auto max-w-sm rounded-xl border border-sky-500/40 bg-[#151E32] p-3 text-sm text-white shadow-lg">{mensagem}</p>}
    </>;
}
