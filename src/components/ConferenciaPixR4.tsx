'use client';

import { useEffect, useState, type FormEvent } from 'react';

type Pedido = { tipo: 'pacote' | 'pendencias'; txid: string; aulas: number; valor_centavos: number; nome: string };
const botao = 'rounded-xl border border-sky-500/40 px-3 py-2 font-semibold transition-all duration-150 ease-out hover:bg-sky-500/10 active:scale-[0.98] disabled:opacity-50';

export default function ConferenciaPixR4() {
    const [pedidos, setPedidos] = useState<Pedido[]>([]);
    const [revisao, atualizar] = useState(0);
    const [selecionado, selecionar] = useState<Pedido | null>(null);
    const [carregando, carregar] = useState(true);
    const [salvando, salvar] = useState(false);
    const [mensagem, avisar] = useState('');
    useEffect(() => {
        const controle = new AbortController();
        carregar(true);
        fetch('/api/financeiro-r4/conferencia', { signal: controle.signal, cache: 'no-store' })
            .then(async (res) => {
                const dados = await res.json();
                if (!res.ok) throw new Error(dados.error);
                if (!controle.signal.aborted) setPedidos(dados.pedidos);
            }).catch((erro: Error) => {
                if (!controle.signal.aborted) avisar(erro.message);
            }).finally(() => {
                if (!controle.signal.aborted) carregar(false);
            });
        return () => controle.abort();
    }, [revisao]);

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
            avisar(selecionado.tipo === 'pendencias' ? 'Recebimento confirmado. Aulas quitadas.' : 'Recebimento confirmado. Créditos liberados na carteira da família.');
            atualizar((v) => v + 1);
        } catch (erro) {
            avisar(erro instanceof Error ? erro.message : 'Falha ao confirmar.');
        } finally { salvar(false); }
    }

    return <section className="space-y-3 rounded-2xl border border-slate-500/25 p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">Créditos Pix</h3>
            <button type="button" className={botao} disabled={carregando || salvando} onClick={() => atualizar((v) => v + 1)}>Atualizar fila</button>
        </div>
        <p>Confirme o recebimento pelo extrato do Nubank antes de liberar o crédito.</p>
        {mensagem && <p role="status">{mensagem}</p>}
        {carregando ? <p>Carregando cobranças…</p> : pedidos.length === 0 ? <p>Nenhuma cobrança pendente.</p> :
            <ul className="divide-y divide-slate-500/25">{pedidos.map((pedido) => <li key={pedido.txid} className="grid gap-2 py-3">
                <strong>{pedido.nome} · {pedido.tipo === 'pendencias' ? 'Pendências' : 'Pacote'} · {pedido.aulas} aula(s) · {(pedido.valor_centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong>
                <code className="break-all text-xs">{pedido.txid}</code>
                <button type="button" className={botao + ' justify-self-start'} disabled={salvando} onClick={() => { selecionar(pedido); avisar(''); }}>Confirmar recebimento</button>
                {selecionado?.txid === pedido.txid && <form onSubmit={confirmar} className="grid gap-2 rounded-xl border border-slate-500/30 p-3">
                    <label className="grid gap-1">Valor recebido<input required name="valor" inputMode="decimal" className="rounded-lg border border-slate-500/40 bg-transparent p-2 focus:ring-2 focus:ring-sky-500/30" /></label>
                    <label className="grid gap-1">ID End-to-End do Pix<input required name="referencia" maxLength={32} className="rounded-lg border border-slate-500/40 bg-transparent p-2 focus:ring-2 focus:ring-sky-500/30" /></label>
                    <div className="flex flex-wrap gap-2">
                        <button type="submit" className={botao} disabled={salvando}>{salvando ? 'Confirmando…' : selecionado.tipo === 'pendencias' ? 'Confirmar e quitar aulas' : 'Confirmar e liberar créditos'}</button>
                        <button type="button" className={botao} disabled={salvando} onClick={() => selecionar(null)}>Voltar</button>
                    </div>
                </form>}
            </li>)}</ul>}
    </section>;
}
