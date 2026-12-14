'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { FORMAS_ANTECIPADO, type CotacaoAntecipado, type PlanoAntecipado } from '@/lib/pagamento-antecipado-agendamento';
import { reaisCaixa } from '@/lib/fluxo-caixa';
import { cotarPacote } from '@/services/pixWalletService';

export default function ModalPagamentoAntecipadoR4({ cotacao, escuro, inicial, onFechar, onConfirmar }: {
    cotacao: CotacaoAntecipado[];
    escuro: boolean;
    inicial?: PlanoAntecipado[];
    onFechar: () => void;
    onConfirmar: (plano: PlanoAntecipado[]) => void;
}) {
    const dialogo = useRef<HTMLDialogElement>(null);
    const reduzir = useReducedMotion();
    const [plano, setPlano] = useState<PlanoAntecipado[]>(() => cotacao.map(item => ({
        tipo: 'avulso', aulas: Math.ceil(item.minutos / 100), forma: FORMAS_ANTECIPADO[0],
        ...inicial?.find(antigo => antigo.aluno === item.aluno && antigo.mes === item.mes),
        ...item,

    })));
    useEffect(() => {
        const elemento = dialogo.current;
        elemento?.showModal();
        return () => elemento?.close();
    }, []);

    const valor = (item: PlanoAntecipado) => item.tipo === 'avulso' ? item.avulso : cotarPacote(item.aulas, item.base).total;
    const editar = (indice: number, mudanca: Partial<PlanoAntecipado>) =>
        setPlano(itens => itens.map((item, i) => i === indice ? { ...item, ...mudanca } : item));
    const valido = plano.length > 0 && plano.every(item => item.responsavel &&
        (item.tipo === 'avulso' || Number.isInteger(item.aulas) && item.aulas >= Math.ceil(item.minutos / 100) && item.aulas <= 100));
    const campo = 'w-full rounded-lg border border-slate-500/40 px-3 py-2 ' + (escuro ? 'bg-[#0B0F19]' : 'bg-white');

    return <dialog ref={dialogo} aria-labelledby="antecipado-titulo"
        onCancel={e => { e.preventDefault(); e.stopPropagation(); onFechar(); }}
        className="m-auto w-[min(94vw,620px)] max-w-none overflow-visible rounded-2xl bg-transparent p-0 backdrop:bg-slate-950/65">
        <motion.div initial={reduzir ? false : { opacity: 0, scale: .98, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: reduzir ? 0 : .23, ease: 'easeOut' }}
            className={'flex max-h-[85dvh] flex-col gap-4 overflow-y-auto rounded-2xl border border-sky-500/30 p-4 shadow-2xl sm:p-5 ' +
                (escuro ? 'bg-[#151E32] text-slate-100 [color-scheme:dark]' : 'bg-[#F8FAFC] text-slate-950')}>
            <div className="flex items-start justify-between gap-3">
                <div>
                    <h2 id="antecipado-titulo" className="text-lg font-bold">Registrar pagamento antecipado</h2>
                    <p className="text-sm">Confirme os dados do pagamento recebido. O lançamento será gravado ao criar o atendimento.</p>
                </div>
                <button type="button" aria-label="Fechar lançamento" className="rounded-lg px-2 hover:bg-sky-500/10" onClick={onFechar}>×</button>
            </div>
            {plano.map((item, i) => <section key={item.aluno + item.mes} className="grid gap-3 rounded-xl border border-slate-500/30 p-3">
                <div><h3 className="font-bold">{item.nome}</h3>
                    <p className="text-xs">{item.mes.split('-').reverse().join('/')} · {item.minutos} min sem cobertura</p></div>
                {!item.responsavel ? <p className="text-sm text-sky-600">Vincule um responsável ao aluno para lançar o pagamento.</p> : <>
                    <div className="grid gap-2 sm:grid-cols-2">
                        {(['avulso', 'pacote'] as const).map(tipo => <motion.label key={tipo}
                            whileTap={reduzir ? undefined : { scale: .98 }}
                            className={'flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-sm motion-safe:transition-colors ' +
                                (item.tipo === tipo ? 'border-sky-500 bg-sky-500/10' : 'border-slate-500/40 hover:border-sky-500')}>
                            <input type="radio" name={'tipo-' + i} checked={item.tipo === tipo} className="accent-sky-600"
                                onChange={() => editar(i, { tipo })} />
                            {tipo === 'avulso' ? 'Aula avulsa antecipada' : 'Pacote de aulas'}
                        </motion.label>)}
                    </div>
                    {item.tipo === 'pacote' && <label className="grid gap-1 text-sm">Quantidade de aulas
                        <input type="number" min={Math.ceil(item.minutos / 100)} max={100} value={item.aulas || ''}
                            className={campo} onChange={e => editar(i, { aulas: Number(e.target.value) })} />
                    </label>}
                    <label className="grid gap-1 text-sm">Forma de pagamento
                        <select className={campo} value={item.forma} onChange={e => editar(i, { forma: e.target.value as PlanoAntecipado['forma'] })}>
                            {FORMAS_ANTECIPADO.map(forma => <option key={forma}>{forma}</option>)}
                        </select>
                    </label>
                    <motion.p key={valor(item)} initial={reduzir ? false : { opacity: .45 }} animate={{ opacity: 1 }}
                        className="text-right font-bold tabular-nums">{reaisCaixa(valor(item))}</motion.p>
                </>}
            </section>)}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <strong className="tabular-nums">Total · {reaisCaixa(plano.reduce((total, item) => total + valor(item), 0))}</strong>
                <motion.button type="button" disabled={!valido} onClick={() => onConfirmar(plano)}
                    whileTap={reduzir || !valido ? undefined : { scale: .98 }}
                    className="rounded-xl bg-[#0369A1] px-4 py-2 text-sm font-bold text-white motion-safe:transition-colors hover:bg-[#075985] disabled:opacity-50">
                    Usar no agendamento
                </motion.button>
            </div>
        </motion.div>
    </dialog>;
}

