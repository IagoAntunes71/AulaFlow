'use client';

import { useRef, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { ModalCarteira } from './portal/ModalCarteira';
import { acaoPortal } from './portal/NavegacaoPortal';

export default function AvisosCoordenacaoR4({escuro}: {escuro: boolean}) {
    const [aberto, abrir] = useState(false);
    const [titulo, definirTitulo] = useState('');
    const [mensagem, definirMensagem] = useState('');
    const [ocupado, ocupar] = useState(false);
    const [erro, definirErro] = useState('');
    const [publicado, publicar] = useState(false);
    const enviando = useRef(false);
    const campo = 'rounded-xl border border-slate-500/40 bg-transparent p-3 transition-all duration-150 focus:ring-2 focus:ring-sky-500/30';

    async function enviar() {
        if (enviando.current) return;
        enviando.current = true;
        ocupar(true);
        definirErro('');
        try {
            const resposta = await fetch('/api/admin/avisos-coordenacao', {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({titulo, mensagem}),
            });
            if (!resposta.ok) throw new Error((await resposta.json()).error);
            publicar(true);
            definirTitulo('');
            definirMensagem('');
        } catch (falha) {
            definirErro(falha instanceof Error && falha.message ? falha.message : 'Não foi possível publicar o aviso.');
        } finally {
            enviando.current = false;
            ocupar(false);
        }
    }

    return <>
        <button type="button" className={acaoPortal + ' inline-flex items-center gap-2'} onClick={() => {publicar(false); definirErro(''); abrir(true);}}>
            <Megaphone size={17} aria-hidden="true" /> Avisos da coordenação
        </button>
        {aberto && <ModalCarteira titulo="Avisos da coordenação" escuro={escuro} ocupado={ocupado} fechar={() => abrir(false)}>
            {publicado ? <p role="status">Aviso publicado para as famílias.</p> :
                <form className="grid gap-3" onSubmit={e => {e.preventDefault(); void enviar();}}>
                    <p className="text-sm">Todas as famílias verão o aviso ao abrir o Portal do Aluno. Os aparelhos com push ativo também receberão uma notificação.</p>
                    <label className="grid gap-1 text-sm font-semibold">Título
                        <input className={campo} required maxLength={80} value={titulo} onChange={e => definirTitulo(e.target.value)} />
                    </label>
                    <label className="grid gap-1 text-sm font-semibold">Mensagem
                        <textarea className={campo} required rows={5} maxLength={1500} value={mensagem} onChange={e => definirMensagem(e.target.value)} />
                    </label>
                    {erro && <p role="alert" className="text-sm">{erro}</p>}
                    <button type="submit" disabled={ocupado || !titulo.trim() || !mensagem.trim()}
                        className="rounded-xl bg-[#38BDF8] px-4 py-3 font-bold text-slate-950 transition-all duration-150 ease-out hover:brightness-110 hover:shadow-md active:scale-[0.98] disabled:opacity-50">
                        {ocupado ? 'Publicando…' : 'Publicar para todas as famílias'}
                    </button>
                </form>}
        </ModalCarteira>}
    </>;
}
