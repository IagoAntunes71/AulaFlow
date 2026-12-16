'use client';

import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import OnboardingPushR4 from '../pwa/OnboardingPushR4';
import CentralNotificacoes from './CentralNotificacoes';
import { Bell } from 'lucide-react';
import ComunicadoCoordenacaoR4, { type Comunicado } from '../ComunicadoCoordenacaoR4';
import { acaoPortal } from './NavegacaoPortal';

const rota = '/api/cliente/push';

async function comPrazo<T>(operacao: Promise<T>, etapa: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([operacao, new Promise<never>((_, rejeitar) => {
            timer = setTimeout(() => rejeitar(new Error(etapa + ' demorou demais. Tente novamente.')), 12000);
        })]);
    } finally { clearTimeout(timer); }
}

async function salvar(dados: object) {
    const resposta = await comPrazo(fetch(rota,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(dados)}), 'A resposta do servidor');
    if (!resposta.ok) {
        const dados = await resposta.json().catch(() => null);
        throw new Error(dados?.erro || 'Não foi possível atualizar as notificações.');
    }
}

async function assinatura() {
    const registro = await navigator.serviceWorker?.getRegistration('/portal');
    if (!registro || new URL(registro.scope).pathname.replace(/\/$/, '') !== '/portal') return null;
    return registro.pushManager?.getSubscription();
}

export async function desligarPushAluno() {
    const sub = await comPrazo(assinatura(), 'A consulta da inscrição');
    if (!sub) return;
    try { await salvar({acao:'remover',endpoint:sub.endpoint}); }
    finally { await comPrazo(sub.unsubscribe(), 'A desativação da inscrição'); }
}

const mapear = (preferencias: Record<string,boolean>) => ({
    credito: preferencias['Aprovação de créditos Pix'] !== false,
    feedback: preferencias['Feedback do professor disponível'] !== false,
    confirmacao: preferencias['Confirmação de agendamento'] !== false,
    lembrete: preferencias['Lembrete 2h antes da aula'] !== false,
    coordenacao: preferencias['Avisos da coordenação'] !== false,
});

export default function PushAlunoPortal({ preferencias, escuro, mostrarControle, conta, pushCredito, abrirFeedback }: {
    preferencias:Record<string,boolean>; escuro:boolean; mostrarControle:boolean; conta:string; pushCredito:boolean; abrirFeedback:(id:string)=>void;
}) {
    const [aviso, atualizar] = useState<Comunicado|null>(null);
    const [historicoAberto, setHistoricoAberto] = useState<Comunicado | null>(null);
    const visivel = historicoAberto ?? aviso;
    const [erro, avisar] = useState('');
    const [ativo, ativar] = useState<boolean | null>(null);
    const [adiado, adiar] = useState(false);
    const emAtivacao = useRef(false);
    const [ocupado, ocupar] = useState(false);
    const [reabrir, incrementarReabertura] = useState(0);
    const [revisao, revisar] = useState(0);
    useEffect(() => {
        const controle = new AbortController();
        async function carregar() {
            try {
                const res = await fetch(rota,{signal:controle.signal,cache:'no-store'});
                if (res.ok && !controle.signal.aborted) {
                    const dados = await res.json();
                    if (!controle.signal.aborted) atualizar(dados.aviso);
                }
            } catch {}
        }
        void carregar();
        const timer = setInterval(carregar,30000);
        window.addEventListener('focus',carregar);
        function aoVoltar() { if (!document.hidden) void carregar(); }
        document.addEventListener('visibilitychange',aoVoltar);
        return () => { controle.abort(); clearInterval(timer); window.removeEventListener('focus',carregar); document.removeEventListener('visibilitychange',aoVoltar); };
    },[revisao, conta]);

    useEffect(() => {
        let vigente = true;
        async function sincronizar() {
            if (emAtivacao.current) return;
            try {
                const sub = typeof Notification !== 'undefined' && Notification.permission === 'granted'
                    ? await comPrazo(assinatura(), 'A consulta da inscrição') : null;
                if (!vigente || emAtivacao.current) return;
                if (sub) await salvar({acao:'registrar',...sub.toJSON(),preferencias:mapear(preferencias)});
                if (vigente && !emAtivacao.current) ativar(Boolean(sub));
            } catch {
                if (vigente && !emAtivacao.current) ativar(false);
            }
        }
        void sincronizar();
        window.addEventListener('focus', sincronizar);
        return () => { vigente = false; window.removeEventListener('focus', sincronizar); };
    },[preferencias]);

    async function configurar() {
        if (emAtivacao.current) return;
        emAtivacao.current = true;
        ocupar(true); avisar('');
        try {
            if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
                throw new Error('Abra o Portal do Aluno instalado em um aparelho compatível com notificações.');
            }
            if (await Notification.requestPermission() !== 'granted') throw new Error('Permita notificações deste aplicativo nas configurações do aparelho.');
            const res = await comPrazo(fetch(rota,{cache:'no-store'}), 'A consulta ao servidor');
            const {chave} = await comPrazo(res.json(), 'A leitura da configuração');
            if (!res.ok || !chave) throw new Error('A secretaria ainda não configurou o envio de notificações.');
            if (!/^\/portal(?:\/|$)/.test(location.pathname)) {
                location.assign('/portal');
                return;
            }
            const registro = await comPrazo(navigator.serviceWorker.register('/r4-sw.js', { scope: '/portal', updateViaCache: 'none' }), 'O registro do aplicativo');
            if (!registro || new URL(registro.scope).pathname.replace(/\/$/, '') !== '/portal') {
                throw new Error('O aplicativo ainda está iniciando. Tente novamente em instantes.');
            }
            const worker = registro.installing ?? registro.waiting;
            if (!registro.active && worker) await new Promise<void>((resolve,reject) => {
                const timer = setTimeout(()=>reject(new Error('Abra o perfil e tente ativar novamente.')),8000);
                worker.addEventListener('statechange',()=>{
                    if (worker.state==='activated') { clearTimeout(timer); resolve(); }
                    if (worker.state==='redundant') { clearTimeout(timer); reject(new Error('Não foi possível ativar o serviço de notificações.')); }
                });
            });
            const chaveBinaria = Uint8Array.from(atob(chave.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
            const sub = await comPrazo(registro.pushManager.getSubscription(), 'A consulta da inscrição') ??
                await comPrazo(registro.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:chaveBinaria}), 'A inscrição no serviço de push');
            await salvar({acao:'registrar',...sub.toJSON(),preferencias:mapear(preferencias)});
            ativar(true);
            void (async () => {
                const raiz = await navigator.serviceWorker.getRegistration('/');
                if (raiz && new URL(raiz.scope).pathname === '/') {
                    const anterior = await raiz.pushManager.getSubscription();
                    if (anterior && anterior.endpoint !== sub.endpoint) {
                        await anterior.unsubscribe();
                        await salvar({acao:'remover',endpoint:anterior.endpoint}).catch(() => {});
                    }
                }
                const legado = await navigator.serviceWorker.getRegistration('/push-aluno/');
                if (legado && new URL(legado.scope).pathname === '/push-aluno/') {
                    const anterior = await legado.pushManager.getSubscription();
                    if (anterior) {
                        await anterior.unsubscribe();
                        await salvar({acao:'remover',endpoint:anterior.endpoint}).catch(() => {});
                    }
                    await legado.unregister();
                }
            })().catch(() => {});
        } catch (falha) { avisar(falha instanceof Error ? falha.message : 'Não foi possível configurar o push.'); }
        finally { emAtivacao.current = false; ocupar(false); }
    }

    async function testar() {
        ocupar(true);
        avisar('');
        try {
            const sub = await comPrazo(assinatura(), 'A consulta da inscrição');
            if (!sub) throw new Error('Ative as notificações neste aparelho antes de testar.');
            await salvar({ acao: 'teste', endpoint: sub.endpoint });
            avisar('O serviço aceitou o teste. Confira as notificações deste aparelho.');
        } catch (falha) {
            avisar(falha instanceof Error ? falha.message : 'Não foi possível enviar o teste.');
        } finally {
            ocupar(false);
        }
    }

    async function fecharAviso() {
        if (!visivel) return;
        try {
            await salvar({acao:'ler',id:visivel.id});
            atualizar(atual => atual?.id === visivel.id ? null : atual);
            setHistoricoAberto(null);
            avisar('');
            revisar(v=>v+1);
        }
        catch { avisar('Não foi possível registrar a leitura. Tente fechar novamente.'); incrementarReabertura(v=>v+1); }
    }

    const onboarding = ativo === false && !adiado;
    const ativarNesteAparelho = (central = false) => <button type="button"
        className={acaoPortal + ' flex w-full items-center gap-2 transition-all duration-150 hover:bg-sky-500/10 motion-safe:active:scale-[0.98]'}
        disabled={ocupado} onClick={() => void configurar()}>
        <Bell size={17} aria-hidden="true" />{ocupado ? 'Configurando…' : 'Ativar notificações neste aparelho'}
        {central && <span className="ml-auto text-xs">Neste dispositivo</span>}
    </button>;
    const [localControle, setLocalControle] = useState<HTMLElement | null>(null);
    useEffect(() => {
        setLocalControle(mostrarControle ? document.getElementById('controle-push-perfil') : null);
    }, [mostrarControle]);
    const controle = mostrarControle && <div className="grid gap-2">
            {ativo === false && ativarNesteAparelho()}
            <button type="button" className={acaoPortal + ' transition-all duration-150 ease-out active:scale-[0.98] disabled:opacity-50'}
                disabled={ocupado || ativo !== true} onClick={() => void testar()}>
                Enviar notificação de teste
            </button>
            {erro && !aviso && <p role="status" className="text-sm">{erro}</p>}
        </div>;
    return <>
        <CentralNotificacoes conta={conta} escuro={escuro} pushAtivo={pushCredito} abrirFeedback={abrirFeedback}
            abrirComunicado={item => { avisar(''); setHistoricoAberto(item); }}
            lembretePush={ativo === false && <div className="mb-2 grid gap-2 rounded-xl bg-sky-500/10 p-2">
                {ativarNesteAparelho(true)}
                {erro && !aviso && <p role="status" className="text-xs">{erro}</p>}
            </div>} />
        {onboarding && <OnboardingPushR4 escuro={escuro} ocupado={ocupado} mensagem={erro}
            ativar={() => void configurar()} adiar={() => adiar(true)} />}
        {controle && localControle ? createPortal(controle, localControle) : controle}
        {visivel && (historicoAberto || (ativo !== null && !onboarding)) && <ComunicadoCoordenacaoR4 key={visivel.id + ':' + reabrir} aviso={visivel}
            confirmar={fecharAviso} erro={erro} />}
    </>;
}


