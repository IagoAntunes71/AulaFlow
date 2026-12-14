'use client';

import { InlineLoadingState } from '@/components/ui/ModuleLoadingState';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import ModalFinanceiroAdminR4 from './admin/ModalFinanceiroAdminR4';
import { Copy } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

type Pedido = { tipo: 'pacote' | 'pendencias'; txid: string; aulas: number; valor_centavos: number; nome: string; pago_em?: string | null };
const botao = 'rounded-xl border border-sky-500/40 px-3 py-2 font-semibold transition-all duration-150 ease-out hover:bg-sky-500/10 active:scale-[0.98] disabled:opacity-50';

export default function ConferenciaPixR4({ pagina = false, escuro = false, revisaoExterna = 0, mes, onResumo, onConfirmado }: {
    pagina?: boolean; escuro?: boolean; revisaoExterna?: number; mes?: string;
    onResumo?: (resumo: { quantidade: number; total: number } | null) => void;
    onConfirmado?: () => void;
} = {}) {
    const reduzir = useReducedMotion();
    const [busca, buscar] = useState('');
    const [filtro, filtrar] = useState('Pendentes');
    const [pedidos, setPedidos] = useState<Pedido[]>([]);
    const [revisao, atualizar] = useState(0);
    const [selecionado, selecionar] = useState<Pedido | null>(null);
    const [carregando, carregar] = useState(true);
    const [salvando, salvar] = useState(false);
    const [mensagem, avisar] = useState('');
    useEffect(() => {
        const controle = new AbortController();
        carregar(true);
        fetch('/api/financeiro-r4/conferencia' + (mes ? '?mes=' + encodeURIComponent(mes) : ''), { signal: controle.signal, cache: 'no-store' })
            .then(async (res) => {
                const dados = await res.json();
                if (!res.ok) throw new Error(dados.error);
                if (!controle.signal.aborted) {
                    const fila: Pedido[] = dados.pedidos;
                    setPedidos(fila);
                    const pendentes = fila.filter(pedido => !pedido.pago_em);
                    onResumo?.({ quantidade: pendentes.length, total: pendentes.reduce((soma, pedido) => soma + Number(pedido.valor_centavos), 0) });
                }
            }).catch((erro: Error) => {
                if (!controle.signal.aborted) {
                    setPedidos([]);
                    onResumo?.(null);
                    avisar(erro.message);
                }
            }).finally(() => {
                if (!controle.signal.aborted) carregar(false);
            });
        return () => controle.abort();
    }, [revisao, revisaoExterna, onResumo, mes]);

    async function confirmar(evento: FormEvent<HTMLFormElement>) {
        evento.preventDefault();
        if (!selecionado || salvando) return;
        const campos = new FormData(evento.currentTarget);
        const valor = String(campos.get('valor') ?? '').trim().replace(',', '.');
        if (!/^\d+(\.\d{1,2})?$/.test(valor)) { avisar('Informe o valor recebido em reais.'); return; }
        salvar(true);
        avisar('');
        try {
            const res = await fetch('/api/financeiro-r4/conferencia', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: selecionado.txid, centavos: Math.round(Number(valor) * 100), referencia: String(campos.get('referencia') ?? '').trim() }),
            });
            const dados = await res.json();
            if (!res.ok) throw new Error(dados.error);
            selecionar(null);
            onConfirmado?.();
            avisar(selecionado.tipo === 'pendencias' ? 'Recebimento confirmado. Aulas quitadas.' : 'Recebimento confirmado. Créditos liberados na carteira da família.');
            atualizar((v) => v + 1);
        } catch (erro) {
            avisar(erro instanceof Error ? erro.message : 'Falha ao confirmar.');
        } finally { salvar(false); }
    }

    const termo = busca.trim().toLocaleLowerCase('pt-BR');
    const visiveis = pedidos.filter(pedido => !pagina ||
        ((filtro === 'Todos' || Boolean(pedido.pago_em) === (filtro === 'Liberados')) &&
        (pedido.nome + ' ' + pedido.txid).toLocaleLowerCase('pt-BR').includes(termo)));
    const formulario = selecionado && (<form onSubmit={confirmar} className="grid gap-2 rounded-xl border border-slate-500/30 p-3">
                    <label className="grid gap-1">Valor recebido<input required name="valor" inputMode="decimal" className="rounded-lg border border-slate-500/40 bg-transparent p-2 focus:ring-2 focus:ring-sky-500/30" /></label>
                    <label className="grid gap-1">ID End-to-End do Pix<input required name="referencia" maxLength={32} className="rounded-lg border border-slate-500/40 bg-transparent p-2 focus:ring-2 focus:ring-sky-500/30" /></label>
                    <div className="flex flex-wrap gap-2">
                        <button type="submit" className={botao} disabled={salvando}>{salvando ? 'Confirmando…' : selecionado.tipo === 'pendencias' ? 'Confirmar e quitar aulas' : 'Confirmar e liberar créditos'}</button>
                        <button type="button" className={botao} disabled={salvando} onClick={() => selecionar(null)}>Voltar</button>
                    </div>
                </form>);
    return <section className="space-y-3 rounded-2xl border border-slate-500/25 p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">Créditos Pix</h3>
            {!pagina && <button type="button" className={botao} disabled={carregando || salvando} onClick={() => atualizar((v) => v + 1)}>Atualizar fila</button>}
        </div>
        <p>Confirme o recebimento pelo extrato do Nubank antes de liberar o crédito.</p>
        {pagina && <div className="flex flex-wrap gap-2">
            <input type="search" aria-label="Buscar recebimentos" placeholder="Buscar responsável ou código"
                className="min-w-0 flex-1 rounded-xl border border-current/15 px-3 py-2" value={busca} onChange={e => buscar(e.target.value)} />
            <select aria-label="Status da fila" className={'rounded-xl border border-current/15 px-3 py-2 ' + (escuro ? 'bg-[#151E32]' : 'bg-white')}
                value={filtro} onChange={e => filtrar(e.target.value)}>
                {['Pendentes', 'Liberados', 'Todos'].map(item => <option key={item}>{item}</option>)}
            </select>
        </div>}
        {mensagem && (!pagina || !selecionado) && <p role="status">{mensagem}</p>}
        {carregando ? <InlineLoadingState title="Carregando cobranças…" /> : visiveis.length === 0 ? <p>Nenhuma cobrança para este filtro.</p> :
            <ul className={pagina ? "grid gap-3" : "divide-y divide-slate-500/25"}>{visiveis.map((pedido) => <li key={pedido.txid} className={pagina ? 'grid min-w-0 gap-2 rounded-2xl border border-[var(--r4-borda)] p-4 ' + (escuro ? 'bg-[#151E32]' : 'bg-white') : 'grid gap-2 py-3'}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><strong>{pedido.nome}</strong>
                        <p className="text-xs opacity-80">{pedido.tipo === 'pendencias' ? 'Pendências' : 'Pacote'} · {pedido.aulas} aula(s)</p>
                    </div>
                    <strong className={escuro ? 'text-base text-[#38BDF8]' : 'text-base text-[#0284C7]'}>
                        {(pedido.valor_centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </strong>
                </div>
                <div className="flex min-w-0 items-center gap-2"><code className="break-all text-xs">{pedido.txid}</code>
                    {pagina && <button type="button" aria-label={'Copiar código de ' + pedido.nome} title="Copiar código"
                        className="shrink-0 rounded-lg p-1.5 transition-colors hover:bg-sky-500/10 focus-visible:outline-2 focus-visible:outline-sky-500"
                        onClick={async () => {
                            try { await navigator.clipboard.writeText(pedido.txid); avisar('Código copiado.'); }
                            catch { avisar('Não foi possível copiar o código.'); }
                        }}><Copy size={14} /></button>}
                </div>
                {pagina && <span className={'justify-self-start rounded-full px-2 py-1 text-xs font-semibold ' + (pedido.pago_em ? 'bg-emerald-500/15' : 'bg-amber-500/15')}>
                    {pedido.pago_em ? 'Liberado' : 'Pendente'}
                </span>}
                {!pedido.pago_em && <button type="button" className={botao + ' justify-self-start'} disabled={salvando} onClick={() => { selecionar(pedido); avisar(''); }}>Confirmar recebimento</button>}
                <AnimatePresence initial={false}>{!pagina && selecionado?.txid === pedido.txid && <motion.div
                    className="overflow-hidden" initial={reduzir ? false : { height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: reduzir ? 0 : 0.2 }}>{formulario}</motion.div>}</AnimatePresence>
            </li>)}</ul>}
        <AnimatePresence>{pagina && selecionado && <ModalFinanceiroAdminR4 key={selecionado.txid} titulo="Confirmar recebimento" subtitulo={selecionado.nome}
            escuro={escuro} ocupado={salvando} fechar={() => selecionar(null)}>
            {mensagem && <p role="status" className="rounded-lg bg-sky-500/10 p-3">{mensagem}</p>}
            {formulario}
        </ModalFinanceiroAdminR4>}</AnimatePresence>
    </section>;
}
