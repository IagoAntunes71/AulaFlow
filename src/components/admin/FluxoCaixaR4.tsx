'use client';

import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, ChevronsUpDown, Download, Plus, Printer, Search, Trash2, Wallet } from 'lucide-react';
import { obterAgoraBahia } from '@/lib/horarios-reforco';
import { dadosCaixa, FONTES_CAIXA, METODOS_CAIXA, reaisCaixa, totalCaixa, type LancamentoCaixa, type TipoCaixa } from '@/lib/fluxo-caixa';
import { gerarCsvRecepcao } from '@/lib/recepcao-financeiro';
import ModalFaturaCaixaR4 from './ModalFaturaCaixaR4';
import css from './FluxoCaixaR4.module.css';

const colunas = ['Fonte / Descritivo', 'Data / Criação', 'Status / Pagamento', 'Serviços', 'Atend.', 'Parcelas', 'Valor'];
const relatorios = ['Todos os lançamentos', 'Somente Entradas', 'Somente Saídas', 'Em Aberto', 'Pagos'];
const rotuloStatus = { aberto: 'Em aberto', pago: 'Pago' };
const dataCurta = (dia: string) => dia.split('-').reverse().join('/');
const normalizar = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const servicos = (l: LancamentoCaixa) => l.itens.length + l.itensOrigem.length + new Set(l.aulas.map(a => a.materia + a.duracao)).size;
const metodo = (l: LancamentoCaixa) => METODOS_CAIXA[l.metodo];
const assinatura = (l: LancamentoCaixa) => (l.tipo === 'entrada' ? '+' : '−') + reaisCaixa(totalCaixa(l));
const valoresOrdenacao = (l: LancamentoCaixa) => [l.descritivo, l.data, rotuloStatus[l.status] + metodo(l),
    servicos(l), l.aulas.length, l.parcelas, (l.tipo === 'entrada' ? 1 : -1) * totalCaixa(l)];

export const ENDERECO_CAIXA = '/api/admin/fluxo-caixa';

export default function FluxoCaixaR4({ escuro, somenteLeitura = false }: { escuro: boolean; somenteLeitura?: boolean }) {
    const reduzir = useReducedMotion();
    const [mes, setMes] = useState(() => obterAgoraBahia().dataISO.slice(0, 7));
    const [lista, setLista] = useState<LancamentoCaixa[]>([]);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState('');
    const [busca, setBusca] = useState('');
    const [relatorio, setRelatorio] = useState('0');
    const [fonte, setFonte] = useState('');
    const [ordem, setOrdem] = useState({ coluna: 1, direcao: -1 });
    const [aberto, setAberto] = useState<LancamentoCaixa | null>(null);
    const [versao, setVersao] = useState(0);
    const [excluindo, setExcluindo] = useState(false);

    const recarregar = useCallback(() => setVersao(v => v + 1), []);
    useEffect(() => {
        const pedido = new AbortController();
        fetch(ENDERECO_CAIXA + '?mes=' + mes, { signal: pedido.signal, cache: 'no-store' })
            .then(async r => {
                const dados = await r.json();
                if (!r.ok) throw new Error(dados.error);
                if (!pedido.signal.aborted) { setLista(dados); setErro(''); }
            }).catch(e => {
                if (!pedido.signal.aborted) { setErro(e.message); setLista([]); }
            }).finally(() => { if (!pedido.signal.aborted) setCarregando(false); });
        return () => pedido.abort();
    }, [mes, versao]);

    const agrupado = {
        entrada: { aberto: 0, pago: 0 },
        saida: { aberto: 0, pago: 0 },
    };
    for (const l of lista) {
        if (l.versao > 0) {
            agrupado[l.tipo][l.status] += totalCaixa(l);
        } else {
            agrupado[l.tipo][l.status] += l.itensOrigem.reduce((n, item) => n + item.quantidade * item.valor, 0);
            for (const aula of l.aulas) agrupado[l.tipo][aula.statusFinanceiro ?? l.status] += aula.valor;
        }
    }
    const entrada = agrupado.entrada.aberto + agrupado.entrada.pago;
    const saida = agrupado.saida.aberto + agrupado.saida.pago;
    const dataMes = new Date(mes + '-01T12:00:00Z');
    const mesTexto = dataMes.toLocaleString('pt-BR', { month: 'long', timeZone: 'UTC' });
    const periodo = mesTexto[0].toUpperCase() + mesTexto.slice(1) + '/' + dataMes.getUTCFullYear();
    const filtrado = lista.filter(l =>
        (!fonte || l.origem === fonte) &&
        (relatorio === '0' || relatorio === '1' && l.tipo === 'entrada' || relatorio === '2' && l.tipo === 'saida' ||
            relatorio === '3' && l.status === 'aberto' || relatorio === '4' && l.status === 'pago') &&
        normalizar([l.descritivo, l.referencia, ...l.aulas.map(a => a.aluno)].join(' ')).includes(normalizar(busca.trim()))
    ).sort((a, b) => {
        const primeiro = valoresOrdenacao(a)[ordem.coluna];
        const segundo = valoresOrdenacao(b)[ordem.coluna];
        return ordem.direcao * (typeof primeiro === 'number' && typeof segundo === 'number'
            ? primeiro - segundo : String(primeiro).localeCompare(String(segundo), 'pt-BR'));
    });

    function mudarMes(delta: number) {
        dataMes.setUTCMonth(dataMes.getUTCMonth() + delta);
        if (dataMes.getUTCFullYear() < 2000 || dataMes.getUTCFullYear() > 2099) return;
        setLista([]);
        setErro('');
        setCarregando(true);
        setMes(dataMes.toISOString().slice(0, 7));
    }

    function novo(tipo: TipoCaixa) {
        const hoje = obterAgoraBahia().dataISO;
        const data = hoje.startsWith(mes) ? hoje : mes + '-01';
        setAberto({ ...dadosCaixa(tipo), id: 'manual:' + crypto.randomUUID(), tipo, data, criacao: data, competencia: mes,
            origem: 'manual', versao: 0, aulas: [], arquivos: [], itensOrigem: [], aulasOrigem: [], removidas: [] });
    }

    function exportarCsv() {
        const blob = new Blob([gerarCsvRecepcao([
            colunas, ...filtrado.map(l => [l.fonte + ' · ' + l.descritivo, dataCurta(l.data), rotuloStatus[l.status] + ' · ' + metodo(l),
                servicos(l), l.aulas.length, l.parcelas, assinatura(l)]),
        ])], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'fluxo-caixa-' + mes + '.csv';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    async function excluir(l: LancamentoCaixa) {
        if (excluindo || !window.confirm('Excluir o lançamento “' + l.descritivo + '”?')) return;
        setExcluindo(true);
        try {
            const query = new URLSearchParams({ id: l.id, versao: String(l.versao) });
            const r = await fetch(ENDERECO_CAIXA + '?' + query, { method: 'DELETE' });
            if (!r.ok) throw new Error((await r.json()).error);
            setLista(atual => atual.filter(item => item.id !== l.id));
            setErro('');
            recarregar();
        } catch (e) {
            setErro((e as Error).message);
        } finally {
            setExcluindo(false);
        }
    }

    return <section className={css.caixa} data-escuro={escuro}>
        <div className={css.controles}>
            <div className={css.periodo}>
                <button type="button" aria-label="Mês anterior" onClick={() => mudarMes(-1)}><ChevronLeft size={18} /></button>
                <AnimatePresence mode="wait" initial={false}>
                    <motion.strong key={mes} initial={reduzir ? false : { opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }} exit={reduzir ? undefined : { opacity: 0, y: -4 }}
                        transition={{ duration: reduzir ? 0 : 0.12 }}>{periodo}</motion.strong>
                </AnimatePresence>
                <button type="button" aria-label="Próximo mês" onClick={() => mudarMes(1)}><ChevronRight size={18} /></button>
            </div>
            <label>Relatório<select value={relatorio} onChange={e => setRelatorio(e.target.value)}>
                {relatorios.map((r, i) => <option key={r} value={i}>{r}</option>)}
            </select></label>
            <label>Fonte / Método<select value={fonte} onChange={e => setFonte(e.target.value)}>
                <option value="">Todas as fontes</option>
                {Object.entries(FONTES_CAIXA).map(([k, nome]) => <option key={k} value={k}>{nome}</option>)}
            </select></label>
            <label className={css.busca}>Buscar
                <span><Search size={16} /><input type="search" placeholder="Aluno ou descritivo" value={busca}
                    onChange={e => setBusca(e.target.value)} /></span>
            </label>
            <div className={css.acoes}>
                <button type="button" onClick={exportarCsv} disabled={carregando}><Download size={16} />CSV</button>
                <button type="button" onClick={() => window.print()} disabled={carregando}><Printer size={16} />Imprimir</button>
            </div>
        </div>

        <div className={css.resumos} aria-busy={carregando}>
            {([
                ['saldo', 'Saldo', entrada - saida, Wallet],
                ['entrada', 'Valor de entrada', entrada, ArrowDownLeft],
                ['saida', 'Valor de saída', saida, ArrowUpRight],
            ] as const).map(([tipo, titulo, valor, Icone], i) => <motion.article key={tipo}
                initial={reduzir ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduzir ? 0 : 0.24, delay: reduzir ? 0 : i * 0.04 }}
                className={css.resumo} data-tipo={tipo}>
                <div className={css.resumoTopo}>
                    <span className={css.icone}><Icone size={23} /></span>
                    <div><h2>{titulo}</h2><strong>{carregando ? '—' : reaisCaixa(valor)}</strong></div>
                </div>
                {tipo !== 'saldo' && <dl className={css.resumoRodape}>
                    <div><dt>Em aberto</dt><dd>{carregando ? '—' : reaisCaixa(agrupado[tipo].aberto)}</dd></div>
                    <div><dt>Pago</dt><dd>{carregando ? '—' : reaisCaixa(agrupado[tipo].pago)}</dd></div>
                </dl>}
            </motion.article>)}
        </div>

        <div className={css.relatorioImpresso}>
            <div className={css.listagemTopo}>
                <h2>Lançamentos <small>{carregando ? '' : filtrado.length}</small></h2>
                <span className={css.soImprimir}>Fluxo de Caixa · {periodo}</span>
                <div className={css.acoes}>
                    <button type="button" className={css.primario} disabled={somenteLeitura} onClick={() => novo('entrada')}><Plus size={16} />Lançar Entrada</button>
                    <button type="button" disabled={somenteLeitura} onClick={() => novo('saida')}><Plus size={16} />Lançar Saída</button>
                </div>
            </div>
            {erro && <p className={css.erro} role="alert">{erro} <button type="button" onClick={recarregar}>Atualizar</button></p>}
            <div className={css.tabelaScroll}>
                <table className={css.tabela}>
                    <thead><tr>{colunas.map((nome, i) => <th key={nome} scope="col"
                        aria-sort={ordem.coluna === i ? ordem.direcao === 1 ? 'ascending' : 'descending' : 'none'}>
                        <button type="button" onClick={() => setOrdem(o => ({ coluna: i, direcao: o.coluna === i ? -o.direcao : 1 }))}>
                            {nome}<ChevronsUpDown size={13} aria-hidden />
                        </button>
                    </th>)}</tr></thead>
                    <tbody>
                        {filtrado.map(l => <tr key={l.id} onClick={somenteLeitura ? undefined : () => setAberto(l)}>
                            <td><button type="button" className={css.descritivo} disabled={somenteLeitura} onClick={e => { e.stopPropagation(); setAberto(l); }}>
                                <span className={css.sinal} data-tipo={l.tipo} aria-hidden>{l.tipo === 'entrada' ? '+' : '−'}</span>
                                <span><small>{l.fonte}</small><strong>{l.descritivo}</strong></span>
                            </button></td>
                            <td>{dataCurta(l.data)}<small>{dataCurta(l.criacao)}</small></td>
                            <td><button type="button" className={css.badge} data-status={l.status}
                                disabled={somenteLeitura} onClick={e => { e.stopPropagation(); setAberto(l); }}>{rotuloStatus[l.status]}</button><small>{metodo(l)}</small></td>
                            <td>{servicos(l)}</td><td>{l.aulas.length}</td><td>{l.parcelas}</td>
                            <td><span className={css.valor} data-tipo={l.tipo}>{assinatura(l)}</span>
                                {!somenteLeitura && l.id.startsWith('manual:') && <button type="button" className={css.lixeira}
                                    aria-label={'Excluir ' + l.descritivo} disabled={excluindo} onClick={e => { e.stopPropagation(); void excluir(l); }}>
                                    <Trash2 size={15} /></button>}</td>
                        </tr>)}
                        {!filtrado.length && <tr><td colSpan={7} className={css.vazio}>
                            {carregando ? 'Carregando lançamentos…' : 'Nenhum lançamento para os filtros selecionados.'}
                        </td></tr>}
                    </tbody>
                </table>
            </div>
        </div>
        <AnimatePresence>
            {aberto && <ModalFaturaCaixaR4 key={aberto.id} inicial={aberto} escuro={escuro} mes={mes}
                onFechar={() => setAberto(null)} onSalvar={() => { setAberto(null); recarregar(); }} />}
        </AnimatePresence>
    </section>;
}

