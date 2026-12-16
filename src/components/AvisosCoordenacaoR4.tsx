'use client';

import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Megaphone, X } from 'lucide-react';
import { ModalCarteira } from './portal/ModalCarteira';
import { acaoPortal } from './portal/NavegacaoPortal';

type Publico = 'portal' | 'professores' | 'especificos';
type Destinatario = { id: number; nome: string; tipo: 'aluno' | 'professor' };
const chave = (item: Destinatario) => item.tipo + ':' + item.id;
const tipoNome = (item: Destinatario) => item.tipo === 'aluno' ? 'Aluno' : 'Professor';
const explicacoes = {
    portal: 'O comunicado aparece no Portal do Aluno. Dispositivos com alertas ativos recebem uma notificação genérica.',
    professores: 'O comunicado aparece no Painel do Professor para toda a equipe docente.',
    especificos: 'Selecione alunos com acesso ao Portal e professores da equipe. Cada comunicado aparece apenas nas contas selecionadas.',
};

export default function AvisosCoordenacaoR4({escuro, classeCartao}: {escuro: boolean; classeCartao?: string}) {
    const [aberto, abrir] = useState(false);
    const [titulo, definirTitulo] = useState('');
    const [mensagem, definirMensagem] = useState('');
    const [validoAte, definirValidoAte] = useState('');
    const [arquivo, definirArquivo] = useState<File>();
    const [ocupado, ocupar] = useState(false);
    const [erro, definirErro] = useState('');
    const [publicado, publicar] = useState(false);
    const [confirmando, confirmar] = useState(false);
    const enviando = useRef(false);
    const campo = 'rounded-xl border border-slate-500/40 bg-transparent p-3 transition-all duration-150 focus:ring-2 focus:ring-sky-500/30';

    const [publico, setPublico] = useState<Publico>('portal');
    const [busca, setBusca] = useState('');
    const [selecionados, setSelecionados] = useState<Destinatario[]>([]);
    const [resultado, setResultado] = useState<{ termo: string; itens?: Destinatario[]; erro?: boolean }>();
    const termo = busca.trim();
    const atual = resultado?.termo === termo ? resultado : undefined;
    useEffect(() => {
        if (!aberto || publico !== 'especificos' || termo.length < 2) return;
        const requisicao = new AbortController();
        const timer = setTimeout(async () => {
            try {
                const res = await fetch('/api/admin/avisos-coordenacao?busca=' + encodeURIComponent(termo), { signal: requisicao.signal });
                if (!res.ok) throw new Error();
                const { destinatarios } = await res.json();
                if (!requisicao.signal.aborted) setResultado({ termo, itens: destinatarios });
            } catch {
                if (!requisicao.signal.aborted) setResultado({ termo, erro: true });
            }
        }, 200);
        return () => { clearTimeout(timer); requisicao.abort(); };
    }, [aberto, publico, termo]);

    async function enviar() {
        if (enviando.current) return;
        enviando.current = true;
        ocupar(true);
        definirErro('');
        try {
            let envio: RequestInit;
            if (arquivo) {
                if (arquivo.size > 10_000_000 || !['image/jpeg', 'image/png', 'image/webp'].includes(arquivo.type)) {
                    throw new Error('Selecione uma imagem JPG, PNG ou WebP de até 10 MB.');
                }
                const bitmap = await createImageBitmap(arquivo);
                const canvas = document.createElement('canvas');
                const escala = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
                canvas.width = Math.max(1, Math.round(bitmap.width * escala));
                canvas.height = Math.max(1, Math.round(bitmap.height * escala));
                const contexto = canvas.getContext('2d');
                contexto?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
                bitmap.close();
                if (!contexto) throw new Error('Não foi possível preparar a imagem.');
                const imagem = await new Promise<Blob | null>(resolver => canvas.toBlob(resolver, 'image/webp', .8));
                if (imagem?.type !== 'image/webp' || imagem.size > 750_000) {
                    throw new Error('Não foi possível compactar a imagem. Tente um arquivo menor.');
                }
                const dados = new FormData();
                dados.set('titulo', titulo);
                dados.set('publico', publico);
                dados.set('validoAte', validoAte);
                dados.set('destinatarios', JSON.stringify(selecionados));
                dados.set('imagem', imagem, 'comunicado.webp');
                envio = { body: dados };
            } else {
                envio = { headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ titulo, mensagem, publico, validoAte, destinatarios: selecionados }) };
            }
            const resposta = await fetch('/api/admin/avisos-coordenacao', {
                method: 'POST', ...envio,
            });
            if (!resposta.ok) throw new Error((await resposta.json()).error);
            publicar(true);
            definirTitulo('');
            definirMensagem('');
            definirValidoAte('');
            definirArquivo(undefined);
            setSelecionados([]);
            setBusca('');
        } catch (falha) {
            definirErro(falha instanceof Error && falha.message ? falha.message : 'Não foi possível publicar o aviso.');
        } finally {
            enviando.current = false;
            ocupar(false);
        }
    }

    return <>
        <button type="button" className={classeCartao ?? (acaoPortal + ' inline-flex items-center gap-2')}
            onClick={() => { publicar(false); confirmar(false); definirErro(''); abrir(true); }}>
            {classeCartao ? <>
                <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-lg bg-sky-500/10 p-2 text-[#0284C7] dark:text-[#38BDF8]"><Megaphone size={18} aria-hidden="true" /></span>
                    <span className="rounded-full bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-[#0284C7] dark:text-[#38BDF8]">Portal e Push</span>
                </span>
                <strong className="block text-sm">Avisos da coordenação</strong>
                <span className="block text-xs">Portal do Aluno e Professor · Push</span>
                <span className="block text-xs opacity-80">Publique comunicados gerais ou direcionados com notificação na tela de bloqueio.</span>
            </> : <><Megaphone size={17} aria-hidden="true" /> Avisos da coordenação</>}
        </button>
        {aberto && <ModalCarteira titulo="Avisos da coordenação" escuro={escuro} centralizado fecharArredondado
            rotuloFechar={confirmando && !publicado ? null : undefined} ocupado={ocupado} fechar={() => abrir(false)}>
            {publicado ? <p role="status" className="py-3 text-center">Comunicado publicado.</p> : confirmando ?
                <section aria-labelledby="confirmar-comunicado" className="grid gap-3 motion-safe:transition-opacity motion-safe:starting:opacity-0">
                    <h3 id="confirmar-comunicado" className="font-bold">Confirma a publicação deste comunicado?</h3>
                    <div className="grid gap-1 rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 text-sm">
                        {titulo.trim() ? <strong className="break-words">{titulo.trim()}</strong> :
                            <span className="opacity-75">Comunicado com imagem</span>}
                        <p>{publico === 'portal' ? 'Todas as famílias do Portal do Aluno' :
                            publico === 'professores' ? 'Todos os professores' :
                                selecionados.length === 1 ? 'Destinatário: ' + selecionados[0].nome :
                                    selecionados.length + ' destinatários selecionados'}</p>
                        {arquivo && <p className="truncate">{arquivo.name}</p>}
                        {validoAte && <p>Exibição automática no Portal até {validoAte.split('-').reverse().join('/')}</p>}
                    </div>
                    {erro && <p role="alert" className="text-sm">{erro}</p>}
                    <div className="mx-auto grid w-full max-w-md grid-cols-2 gap-2 pt-1">
                        <button type="button" autoFocus disabled={ocupado}
                            className={acaoPortal + ' min-h-11 rounded-xl! px-2! text-center motion-safe:active:scale-[0.98]'}
                            onClick={() => { confirmar(false); definirErro(''); }}>Voltar para revisar</button>
                        <button type="button" disabled={ocupado} onClick={() => void enviar()}
                            className="min-h-11 rounded-xl bg-[#38BDF8] px-2 py-2 text-center text-sm font-bold text-slate-950 motion-safe:transition-[background-color,scale] hover:bg-sky-400 motion-safe:active:scale-[0.98] disabled:opacity-50">
                            {ocupado ? 'Publicando…' : 'Confirmar publicação'}
                        </button>
                    </div>
                </section> :
                <form className="grid gap-3" onSubmit={e => { e.preventDefault(); confirmar(true); }}>
                    <fieldset disabled={ocupado} className="grid gap-3">
                        <label className="grid gap-1 text-sm font-semibold">Destinatários
                            <select className={campo} value={publico} onChange={e => setPublico(e.target.value as Publico)}>
                                <option value="portal">Portal do Aluno (Todos)</option>
                                <option value="professores">Professores (Todos)</option>
                                <option value="especificos">Destinatários específicos</option>
                            </select>
                        </label>
                        <p className="text-sm">{explicacoes[publico]}</p>
                        {publico === 'especificos' && <>
                            <label className="grid gap-1 text-sm">Buscar aluno ou professor
                                <input className={campo} type="search" value={busca} maxLength={100} onChange={e => setBusca(e.target.value)} />
                            </label>
                            {termo.length >= 2 && <div className="grid max-h-40 gap-1 overflow-y-auto" aria-label="Resultados da busca">
                                {!atual ? <p role="status" className="text-sm">Buscando…</p> : atual.erro ?
                                    <p role="alert" className="text-sm">Não foi possível pesquisar.</p> : atual.itens?.length ?
                                    atual.itens.map(item => <button key={chave(item)} type="button"
                                        disabled={selecionados.length >= 100 || selecionados.some(s => chave(s) === chave(item))}
                                        className="rounded-lg p-2 text-left text-sm transition-colors hover:bg-sky-500/10 disabled:opacity-50"
                                        onClick={() => setSelecionados(lista => [...lista, item])}>{item.nome} · {tipoNome(item)}</button>)
                                    : <p role="status" className="text-sm">Nenhum destinatário encontrado.</p>}
                            </div>}
                            {selecionados.length > 0 && <ul className="flex flex-wrap gap-2">
                                {selecionados.map(item => <li key={chave(item)}>
                                    <button type="button" className="inline-flex items-center gap-2 rounded-full bg-sky-500/15 px-3 py-1 text-xs transition-colors hover:bg-sky-500/25"
                                        aria-label={'Remover ' + item.nome + ' (' + tipoNome(item) + ')'}
                                        onClick={() => setSelecionados(lista => lista.filter(s => chave(s) !== chave(item)))}>
                                        {item.nome} · {tipoNome(item)} <X size={13} aria-hidden="true" />
                                    </button>
                                </li>)}
                            </ul>}
                        </>}
                    </fieldset>
                    <label className="grid gap-1 text-sm font-semibold">Título
                        <input className={campo} required={!arquivo} maxLength={80} value={titulo} onChange={e => definirTitulo(e.target.value)} />
                    </label>
                    {publico !== 'professores' && <label className="grid gap-1 text-sm font-semibold">Validade no Portal (opcional)
                        <input className={campo} type="date" value={validoAte} onChange={e => definirValidoAte(e.target.value)} />
                    </label>}
                    {arquivo ? <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-500/30 p-3 text-sm">
                        <span className="min-w-0 truncate">{arquivo.name}</span>
                        <button type="button" disabled={ocupado} onClick={() => definirArquivo(undefined)}
                            className="rounded-lg px-2 py-1 motion-safe:transition-colors hover:bg-sky-500/10">Remover</button>
                    </div> : <><label className="grid gap-1 text-sm font-semibold">Mensagem
                        <textarea className={campo} required rows={5} maxLength={1500} value={mensagem} onChange={e => definirMensagem(e.target.value)} />
                    </label><label className="block">
                        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={ocupado} aria-label="Anexar imagem"
                            className="peer sr-only" onChange={e => definirArquivo(e.target.files?.[0])} />
                        <span className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-sky-500/40 bg-sky-500/5 px-3 py-2.5 text-sm motion-safe:transition-colors hover:bg-sky-500/10 peer-focus-visible:ring-2 peer-focus-visible:ring-sky-500 peer-disabled:cursor-not-allowed peer-disabled:opacity-50">
                            <ImagePlus size={19} className="shrink-0 text-sky-600 dark:text-sky-300" aria-hidden="true" />
                            <span><strong className="block">Anexar imagem</strong><small className="opacity-75">JPG, PNG ou WebP</small></span>
                        </span>
                    </label></>}
                    {erro && <p role="alert" className="text-sm">{erro}</p>}
                    <button type="submit" disabled={ocupado || (!arquivo && (!titulo.trim() || !mensagem.trim())) || (publico === 'especificos' && !selecionados.length)}
                        className="rounded-full bg-[#38BDF8] px-4 py-3 font-bold text-slate-950 transition-all duration-150 ease-out hover:brightness-110 hover:shadow-md active:scale-[0.98] disabled:opacity-50">
                        {ocupado ? 'Publicando…' : 'Publicar comunicado'}
                    </button>
                </form>}
        </ModalCarteira>}
    </>;
}
