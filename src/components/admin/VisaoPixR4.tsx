import { motion, useReducedMotion } from 'motion/react';
import { ArrowDownToLine, ArrowUpRight, CalendarDays, CircleCheck, Clock, History, Wallet } from 'lucide-react';
import { NumeroInicio } from '../portal/InicioMotion';

export type DadosPixR4 = {
    serie: { dia: number; liberado: number; aguardando: number }[];
    distribuicao: { categoria: string; total: number }[];
    atividades: { id: string; titulo: string; detalhe: string; valor: number; data: string }[];
    cobrancas: number;
};

const cores = ['#0284c7', '#38bdf8', '#14b8a6', '#6366f1'];
const categorias = ['Pix QR Code', 'Pix Presencial', 'Pacotes', 'Aulas Avulsas'];
const reais = (valor: number) => (valor / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBR = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bahia' });

export function IndicadoresPixR4({ dados, fila, periodo, card }: {
    dados: DadosPixR4 | null; fila: { quantidade: number; total: number } | null; periodo: string; card: string;
}) {
    const liberado = dados?.serie.reduce((soma, linha) => soma + Number(linha.liberado), 0);
    const indicadores = [
        { titulo: 'Fila Pix Pendente', valor: fila?.quantidade, detalhe: 'Solicitações para conferir', status: 'Fila', Icone: Clock },
        { titulo: 'Total Aguardando Liberação', valor: fila?.total, detalhe: 'Valor dos Pix na fila', status: 'Pendente', Icone: Wallet, moeda: true },
        { titulo: 'Créditos Liberados no Mês', valor: liberado, detalhe: 'Valor dos Pix confirmados na competência', status: 'Confirmado', Icone: CircleCheck, moeda: true },
    ];
    return <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {indicadores.map(({ titulo, valor, detalhe, status, Icone, moeda }) => <div key={titulo} className={card}>
            <div className="mb-3 flex items-center justify-between gap-2">
                <span className="rounded-lg bg-sky-500/10 p-2 text-sky-500"><Icone size={17} aria-hidden="true" /></span>
                <span className="rounded-full bg-sky-500/10 px-2 py-1 text-xs">{status}</span>
            </div>
            <dt className="text-sm font-medium">{titulo}</dt>
            <dd className="mt-1 text-xl font-bold tabular-nums">{valor === undefined ? '—' : <NumeroInicio valor={valor} formatar={moeda ? reais : undefined} />}</dd>
            <dd className="mt-1 text-xs opacity-75">{detalhe}</dd>
        </div>)}
        <div className={card}>
            <div className="mb-3 flex items-center justify-between gap-2">
                <span className="rounded-lg bg-sky-500/10 p-2 text-sky-500"><CalendarDays size={17} aria-hidden="true" /></span>
                <span className="rounded-full bg-sky-500/10 px-2 py-1 text-xs">Período</span>
            </div>
            <dt className="text-sm font-medium">Competência Atual</dt><dd className="mt-1 text-xl font-bold">{periodo}</dd>
            <dd className="mt-1 text-xs opacity-75">{dados ? <><NumeroInicio valor={dados.cobrancas} /> cobrança(s) no período</> : '—'}</dd>
        </div>
    </dl>;
}

export function GraficosPixR4({ dados, card }: { dados: DadosPixR4; card: string }) {
    const reduzir = useReducedMotion();
    const faixas = Array.from({ length: 5 }, (_, i) => {
        const inicio = i * 7 + 1;
        const fim = Math.min(inicio + 6, 31);
        const itens = dados.serie.filter(item => item.dia >= inicio && item.dia <= fim);
        return { inicio, fim, liberado: itens.reduce((v, i) => v + Number(i.liberado), 0), aguardando: itens.reduce((v, i) => v + Number(i.aguardando), 0) };
    });
    const maximo = Math.max(1, ...faixas.flatMap(f => [f.liberado, f.aguardando]));
    const total = dados.distribuicao.reduce((soma, item) => soma + Number(item.total), 0);
    let anterior = 0;
    const segmentos = categorias.map((categoria, indice) => {
        const quantidade = Number(dados.distribuicao.find(item => item.categoria === categoria)?.total ?? 0);
        const percentual = total ? quantidade / total * 100 : 0;
        const inicio = anterior;
        anterior += percentual;
        return { categoria, quantidade, percentual, inicio, fim: anterior, cor: cores[indice] };
    });
    const fundo = total ? 'conic-gradient(' + segmentos.map(s => s.cor + ' ' + s.inicio + '% ' + s.fim + '%').join(', ') + ')' : '#64748b33';
    return <div className="grid gap-4 lg:grid-cols-12">
        <section className={card + ' lg:col-span-8'}>
            <h2 className="font-bold">Recebimentos &amp; Liberações</h2>
            <p className="my-3 rounded-xl bg-sky-500/10 px-3 py-2 text-xs">Valores da competência agrupados por dia do registro Pix.</p>
            <div className="flex gap-4 text-xs"><span className="text-sky-600">● Liberado</span><span className="opacity-75">● Aguardando</span></div>
            <div className="mt-3 grid grid-cols-5 gap-2">
                {faixas.map(faixa => <div key={faixa.inicio} className="min-w-0 text-center">
                    <div className="flex h-36 items-end justify-center gap-1 border-b border-current/10">
                        {(['liberado', 'aguardando'] as const).map(estado => <div key={estado} className="group relative flex h-full w-1/3 max-w-8 items-end">
                            <motion.button type="button" initial={reduzir ? false : { scaleY: 0 }}
                                animate={{ scaleY: 1 }} transition={{ duration: reduzir ? 0 : 0.25 }}
                                aria-label={estado + ' ' + reais(faixa[estado])} style={{ height: Math.max(2, faixa[estado] / maximo * 100) + '%' }}
                                className={'w-full origin-bottom rounded-t-md focus-visible:outline-2 ' + (estado === 'liberado' ? 'bg-sky-600' : 'bg-sky-400/40')} />
                            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-950 px-2 py-1 text-xs text-white group-focus-within:block group-hover:block">{reais(faixa[estado])}</span>
                        </div>)}
                    </div>
                    <span className="mt-1 block text-xs tabular-nums">{faixa.inicio}–{faixa.fim}</span>
                </div>)}
            </div>
        </section>
        <section className={card + ' lg:col-span-4'}>
            <h2 className="font-bold">Distribuição de Lançamentos</h2>
            <div className="relative mx-auto my-4 grid size-32 place-items-center">
                <div aria-hidden="true" className="absolute inset-0 rounded-full" style={{ background: fundo, maskImage: 'radial-gradient(circle, transparent 53%, black 54%)' }} />
                <strong className="tabular-nums"><NumeroInicio valor={total} /></strong>
            </div>
            <ul className="grid gap-2 text-xs">{segmentos.map(item => <li key={item.categoria} className="flex justify-between gap-2">
                <span className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: item.cor }} />{item.categoria}</span>
                <strong>{item.percentual.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</strong>
            </li>)}</ul>
        </section>
    </div>;
}

export function AtividadePixR4({ dados, card }: { dados: DadosPixR4 | null; card: string }) {
    return <section className={card}>
        <h2 className="flex items-center gap-2 font-bold"><History size={17} /> Atividade Recente</h2>
        {dados && !dados.atividades.length && <p className="mt-4 text-sm opacity-75">Nenhuma atividade registrada.</p>}
        <ol className="mt-4 grid gap-0">
            {dados?.atividades.map(item => {
                const Icone = item.titulo === 'Pix confirmado' ? CircleCheck : item.titulo === 'Pacote lançado' ? ArrowDownToLine : ArrowUpRight;
                return <li key={item.id} className="relative flex gap-3 border-s border-current/10 pb-4 ps-3 last:pb-0">
                    <span className="h-fit rounded-full bg-sky-500/10 p-2 text-sky-500"><Icone size={15} aria-hidden="true" /></span>
                    <div className="min-w-0 text-sm"><strong>{item.titulo}</strong>
                        <p className="break-words opacity-80">{item.detalhe} · {reais(Number(item.valor))}</p>
                        <time className="text-xs opacity-70" dateTime={item.data}>{dataBR.format(new Date(item.data))}</time>
                    </div>
                </li>;
            })}
        </ol>
    </section>;
}
