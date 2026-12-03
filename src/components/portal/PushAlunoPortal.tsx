'use client';

import { createPortal } from 'react-dom';
import { useEffect, useState } from 'react';
import { Bell, Megaphone } from 'lucide-react';
import { ModalCarteira } from './ModalCarteira';
import { acaoPortal } from './NavegacaoPortal';

const rota = '/api/cliente/push';
type Aviso = {id:string; titulo:string; mensagem:string};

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

export default function PushAlunoPortal({ preferencias, escuro, mostrarControle }: {
    preferencias:Record<string,boolean>; escuro:boolean; mostrarControle:boolean;
}) {
    const [aviso, atualizar] = useState<Aviso|null>(null);
    const [erro, avisar] = useState('');
    const [ativo, ativar] = useState(false);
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
    },[revisao]);

    useEffect(() => {
        let vigente = true;
        void (async () => {
            try {
                const sub = await comPrazo(assinatura(), 'A consulta da inscrição');
                if (!vigente) return;
                if (!sub) ativar(false);
                if (sub) await salvar({acao:'registrar',...sub.toJSON(),preferencias:mapear(preferencias)});
                if (vigente && sub) ativar(true);
            } catch { if (vigente) avisar('Não foi possível sincronizar os alertas deste aparelho.'); }
        })();
        return () => { vigente = false; };
    },[preferencias]);

    async function configurar() {
        ocupar(true); avisar('');
        try {
            if (ativo) { await desligarPushAluno(); ativar(false); return; }
            if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
                throw new Error('Abra o Portal do Aluno instalado em um aparelho compatível com notificações.');
            }
            if (await comPrazo(Notification.requestPermission(), 'A permissão do iPhone') !== 'granted') throw new Error('Permita notificações deste aplicativo nas configurações do aparelho.');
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
        finally { ocupar(false); }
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
        if (!aviso) return;
        try { await salvar({acao:'ler',id:aviso.id}); atualizar(null); avisar(''); revisar(v=>v+1); }
        catch { avisar('Não foi possível registrar a leitura. Tente fechar novamente.'); incrementarReabertura(v=>v+1); }
    }

    const localControle = mostrarControle ? document.getElementById('controle-push-perfil') : null;
    const controle = mostrarControle && <div className="grid gap-2">
            <button type="button" className={acaoPortal + ' flex items-center gap-2'} disabled={ocupado} onClick={()=>void configurar()}>
                <Bell size={17} aria-hidden="true" />{ocupado ? 'Configurando…' : ativo ? 'Desativar alertas neste aparelho' : 'Ativar notificações neste aparelho'}
            </button>
            <button type="button" className={acaoPortal + ' transition-all duration-150 ease-out active:scale-[0.98] disabled:opacity-50'}
                disabled={ocupado || !ativo} onClick={() => void testar()}>
                Enviar notificação de teste
            </button>
            {erro && !aviso && <p role="status" className="text-sm">{erro}</p>}
        </div>;
    return <>
        {controle && localControle ? createPortal(controle, localControle) : controle}
        {aviso && <ModalCarteira key={aviso.id + ':' + reabrir} titulo={aviso.titulo} subtitulo="Aviso da coordenação" escuro={escuro} fechar={()=>void fecharAviso()} rotuloFechar="Entendi">
            <span className="grid size-12 place-items-center rounded-full bg-sky-500/15 text-sky-500"><Megaphone size={22} aria-hidden="true" /></span>
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{aviso.mensagem}</p>
            {erro && <p role="status" className="text-sm">{erro}</p>}
        </ModalCarteira>}
    </>;
}


