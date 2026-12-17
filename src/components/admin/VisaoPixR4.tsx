import { motion, useReducedMotion } from 'motion/react';
import { ArrowDownToLine, ArrowUpRight, CalendarDays, CircleCheck, Clock, History, Wallet } from 'lucide-react';
import { NumeroInicio } from '../portal/InicioMotion';

export const filtrosPix = ['Pendentes', 'Aguardando', 'Liberados', 'Todos'] as const;
export type FiltroPix = typeof filtrosPix[number];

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

export function IndicadoresPixR4({ dados, fila, periodo, card, filtro, onFiltrar }: {
    dados: DadosPixR4 | null; fila: { quantidade: number; total: number } | null; periodo: string; card: string; filtro: FiltroPix; onFiltrar: (filtro: FiltroPix) => void;
}) {
    const liberado = dados?.serie.reduce((soma, linha) => soma + Number(linha.liberado), 0);
    const reduzir = useReducedMotion();
    const indicadores = [
        { titulo: 'Fila Pix Pendente', valor: fila?.quantidade, detalhe: 'Solicitações para conferir', status: 'Pendentes', tom: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', Icone: Clock },
        { titulo: 'Total Aguardando Liberação', valor: fila?.total, detalhe: 'Valor dos Pix na fila', status: 'Aguardando', tom: 'bg-violet-500/15 text-violet-700 dark:text-violet-300', Icone: Wallet, moeda: true },
        { titulo: 'Créditos Liberados no Mês', valor: liberado, detalhe: 'Valor dos Pix confirmados na competência', status: 'Liberados', tom: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', Icone: CircleCheck, moeda: true },
    ] as const;
    return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {indicadores.map(indicador => {
            const { titulo, valor, detalhe, status, Icone, tom } = indicador;
            return <motion.button key={titulo} type="button" aria-pressed={status === filtro}
                onClick={() => onFiltrar(status)} whileTap={reduzir ? undefined : { scale: 0.985 }}
                className={card + ' min-w-0 text-left motion-safe:transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-sky-500 aria-pressed:ring-2 aria-pressed:ring-sky-500'}>
            <div className="mb-3 flex items-center justify-between gap-2">
                <span className={'rounded-lg p-2 ' + tom}><Icone size={17} aria-hidden="true" /></span>
                <span className={'rounded-full px-2 py-1 text-xs ' + tom}>{status}</span>
            </div>
            <span className="block text-sm font-medium">{titulo}</span>
            <strong className="mt-1 block text-xl tabular-nums">{valor === undefined ? '-' : <NumeroInicio valor={valor} formatar={'moeda' in indicador ? reais : undefined} />}</strong>
            <span className="mt-1 block text-xs opacity-75">{detalhe}</span>
        </motion.button>;
        })}
        <dl className={card}>
            <div className="mb-3 flex items-center justify-between gap-2">
                <span className="rounded-lg bg-sky-500/10 p-2 text-sky-500"><CalendarDays size={17} aria-hidden="true" /></span>
                <span className="rounded-full bg-sky-500/10 px-2 py-1 text-xs">Período</span>
            </div>
            <dt className="text-sm font-medium">Competência Atual</dt><dd className="mt-1 text-xl font-bold">{periodo}</dd>
            <dd className="mt-1 text-xs opacity-75">{dados ? <><NumeroInicio valor={dados.cobrancas} /> cobrança(s) no período</> : '—'}</dd>
        </dl>
    </div>;
}

export function DistribuicaoPixR4({ dados, card }: { dados: DadosPixR4; card: string }) {
    const total = dados.distribuicao.reduce((soma, item) => soma + Number(item.total), 0);
    const legendas = categorias.map((categoria, indice) => {
        const quantidade = Number(dados.distribuicao.find(item => item.categoria === categoria)?.total ?? 0);
        const percentual = total ? quantidade / total * 100 : 0;
        return { categoria, percentual, cor: cores[indice] };
    });
    const segmentos = legendas.map((item, indice) => {
        const inicio = legendas.slice(0, indice).reduce((soma, anterior) => soma + anterior.percentual, 0);
        return { ...item, inicio, fim: inicio + item.percentual };
    });
    const fundo = total ? 'conic-gradient(' + segmentos.map(s => s.cor + ' ' + s.inicio + '% ' + s.fim + '%').join(', ') + ')' : '#64748b33';
    return <section className={card}>
            <h2 className="font-bold">Distribuição de Lançamentos</h2>
            <div className="relative mx-auto my-4 grid size-32 place-items-center">
                <div aria-hidden="true" className="absolute inset-0 rounded-full" style={{ background: fundo, maskImage: 'radial-gradient(circle, transparent 53%, black 54%)' }} />
                <strong className="tabular-nums"><NumeroInicio valor={total} /></strong>
            </div>
            <ul className="grid gap-2 text-xs">{segmentos.map(item => <li key={item.categoria} className="flex justify-between gap-2">
                <span className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: item.cor }} />{item.categoria}</span>
                <strong>{item.percentual.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</strong>
            </li>)}</ul>
    </section>;
}

export function AtividadePixR4({ dados, card }: { dados: DadosPixR4 | null; card: string }) {
    return <section className={card}>
        <h2 className="flex items-center gap-2 font-bold"><History size={17} /> Atividade Recente</h2>
        {dados && !dados.atividades.length && <p className="mt-4 text-sm opacity-75">Nenhuma atividade registrada.</p>}
        <ol className="mt-4 grid gap-0">
            {dados?.atividades.map(item => {
                const Icone = item.titulo === 'Pix confirmado' ? CircleCheck : item.titulo === 'Pacote lançado' ? ArrowDownToLine : ArrowUpRight;
                return <li key={item.id} className="relative flex gap-3 border-s border-current/10 pb-4 ps-3 last:pb-0">
                    <span className={'h-fit rounded-full p-2 ' + (Icone === CircleCheck ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300' : Icone === ArrowDownToLine ? 'bg-violet-500/15 text-violet-600 dark:text-violet-300' : 'bg-sky-500/10 text-sky-600 dark:text-sky-300')}><Icone size={15} aria-hidden="true" /></span>
                    <div className="min-w-0 text-sm"><strong>{item.titulo}</strong>
                        <p className="break-words opacity-80">{item.detalhe} · {reais(Number(item.valor))}</p>
                        <time className="text-xs opacity-70" dateTime={item.data}>{dataBR.format(new Date(item.data))}</time>
                    </div>
                </li>;
            })}
        </ol>
    </section>;
}
