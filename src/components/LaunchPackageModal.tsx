'use client';

import { eventoPacotesR4 } from '@/lib/pacotesSaldo';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CircleCheck, CreditCard, Landmark, QrCode, Wallet } from 'lucide-react';
import { cotarPacote, pacotesPix } from '@/services/pixWalletService';
import SeletorCompetenciaR4, { formatarMesCompetencia } from './admin/SeletorCompetenciaR4';
import ModalFinanceiroAdminR4 from './admin/ModalFinanceiroAdminR4';
import { ModalCarteira } from './portal/ModalCarteira';

type Familia = { id: number; nome: string; telefone: string; alunos: string[]; alunos_ids?: number[] };

export default function LaunchPackageModal({ mes, escuro, fechar, atualizar, inline = false, onFechamento, alunoInicial = 0 }: {
    alunoInicial?: number; onFechamento?: (id: number, mes: string) => void; inline?: boolean; mes: string; escuro: boolean; fechar: () => void; atualizar?: () => void;
}) {
    const reduzir = useReducedMotion();
    const [etapa, setEtapa] = useState(1);
    const [alunoEscolhido, setAlunoEscolhido] = useState(alunoInicial);
    const [buscandoInicial, setBuscandoInicial] = useState(alunoInicial > 0);
    const [competencia, setCompetencia] = useState(mes);
    const [quantidade, setQuantidade] = useState('1');
    const [valorDigitado, setValorDigitado] = useState('');
    const [forma, setForma] = useState('Pix Presencial');
    const [observacao, setObservacao] = useState('');
    const [valorConfirmado, setValorConfirmado] = useState<number | null>(null);
    const [avulso, setAvulso] = useState<number | null>(null);
    const etapaFinanceira = Boolean(onFechamento);
    useEffect(() => {
        if (!etapaFinanceira) return;
        const controle = new AbortController();
        fetch('/api/financeiro-r4/lancamentos?cotacao=1', { signal: controle.signal, cache: 'no-store' })
            .then(async res => {
                if (!res.ok) throw new Error();
                const dados = await res.json();
                if (!controle.signal.aborted) setAvulso(dados.avulso);
            }).catch(() => {});
        return () => controle.abort();
    }, [etapaFinanceira]);
    const [busca, buscar] = useState('');
    const [familias, listar] = useState<Familia[]>([]);
    const [familia, escolher] = useState<Familia | null>(null);
    const [pacote, selecionar] = useState('1');
    const [erro, avisar] = useState('');
    const [ocupado, salvar] = useState(false);
    const [concluido, concluir] = useState(false);
    const envio = useRef(false);
    const referencia = useRef<{ dados: string; id: string } | null>(null);
    const campo = 'rounded-lg border border-slate-500/40 bg-transparent p-2 transition-all duration-150 focus:ring-2 focus:ring-sky-500/30';
    useEffect(() => {
        if (!alunoInicial) return;
        const controle = new AbortController();
        fetch('/api/financeiro-r4/lancamentos?aluno=' + alunoInicial, { signal: controle.signal, cache: 'no-store' })
            .then(async resposta => {
                const resultado = await resposta.json();
                if (!resposta.ok) throw new Error(resultado.error);
                const familiaInicial: Familia | undefined = resultado.familias?.[0];
                if (!familiaInicial) throw new Error('Não foi possível vincular o aluno a uma carteira ativa.');
                if (!controle.signal.aborted) escolher(familiaInicial);
            }).catch((falha: Error) => {
                if (!controle.signal.aborted) {
                    setAlunoEscolhido(0);
                    avisar(falha.message || 'Não foi possível buscar o aluno.');
                }
            }).finally(() => {
                if (!controle.signal.aborted) setBuscandoInicial(false);
            });
        return () => controle.abort();
    }, [alunoInicial]);

    useEffect(() => {
        if (familia || busca.trim().length < 2) return;
        const controle = new AbortController();
        const timer = setTimeout(async () => {
            try {
                const res = await fetch('/api/financeiro-r4/lancamentos?busca=' + encodeURIComponent(busca), { signal: controle.signal });
                const resultado = await res.json();
                if (!res.ok) throw new Error(resultado.error);
                if (!controle.signal.aborted) listar(resultado.familias);
            } catch { if (!controle.signal.aborted) avisar('Não foi possível buscar famílias.'); }
        }, 200);
        return () => { clearTimeout(timer); controle.abort(); };
    }, [busca, familia]);

    async function enviar(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!familia || (etapaFinanceira && !alunoEscolhido) || envio.current || concluido) return;
        const valores = new FormData(e.currentTarget);
        const valor = String(valores.get('valor') ?? '').trim().replace(',', '.');
        if (pacote === 'personalizado' && !/^\d+(\.\d{1,2})?$/.test(valor)) {
            avisar('Informe o valor pago em reais.'); return;
        }
        const dados = {
            conta: Number(familia.id), aluno: alunoEscolhido || null, pacote, aulas: Number(valores.get('aulas')), pago: Math.round(Number(valor) * 100),
            mes: valores.get('mes'), forma: valores.get('forma'), observacao: valores.get('observacao'),
        };
        const chave = JSON.stringify(dados);
        if (referencia.current?.dados !== chave) referencia.current = { dados: chave, id: crypto.randomUUID() };
        envio.current = true;
        salvar(true);
        avisar('');
        try {
            const resposta = await fetch('/api/financeiro-r4/lancamentos', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...dados, id: referencia.current.id }) });
            const resultado = await resposta.json();
            if (!resposta.ok) throw new Error(resultado.error);
            if (Number.isSafeInteger(resultado.pagoCentavos)) setValorConfirmado(resultado.pagoCentavos);
            concluir(true);
            window.dispatchEvent(new Event(eventoPacotesR4));
            atualizar?.();
        } catch (falha) { avisar(falha instanceof Error ? falha.message : 'Não foi possível lançar o pacote.'); }
        finally { envio.current = false; salvar(false); }
    }

    const conteudo = <>
        {erro && <p role="alert">{erro}</p>}
        {concluido ? <div className="space-y-3">
            <p role="status">Pacote creditado na carteira da família.</p>
            {inline && <button type="button" className="rounded-lg border border-slate-500/30 px-3 py-2 text-sm transition-colors hover:bg-sky-500/10"
                onClick={() => { concluir(false); escolher(null); setAlunoEscolhido(0); buscar(''); listar([]); selecionar('1'); referencia.current = null; }}>Lançar outro pacote</button>}
        </div> : !familia ? <>
            <label className="grid gap-1 text-sm">Nome do responsável, aluno ou WhatsApp
                <input value={busca} className={campo} onChange={(e) => { buscar(e.target.value); listar([]); avisar(''); }} />
            </label>
            <ul className="grid gap-2">{familias.map((item) => <li key={item.id}>
                <button type="button" onClick={() => {
                    escolher(item);
                    setAlunoEscolhido(item.alunos_ids?.length === 1 ? Number(item.alunos_ids[0]) : 0);
                }} className="w-full rounded-xl border border-slate-500/30 p-3 text-left transition-all duration-150 hover:border-sky-500/50 active:scale-[0.98]">
                    <strong>{item.nome} · {item.telefone}</strong><p className="text-xs">{item.alunos.join(' · ')}</p>
                </button>
            </li>)}</ul>
        </> : <form onSubmit={(e) => void enviar(e)} className="grid gap-3 text-sm">
            <p><strong>Carteira unificada</strong> · {familia.nome} <button type="button" className="underline" disabled={ocupado}
                onClick={() => { escolher(null); setAlunoEscolhido(0); }}>Trocar</button></p>
            {pacote !== '1' && <label className="grid gap-1">Aluno<select className={campo} required value={alunoEscolhido || ''} disabled={ocupado}
                onChange={e => setAlunoEscolhido(Number(e.target.value))}>
                <option value="">Selecione</option>
                {familia.alunos_ids?.map((id, indice) => <option key={id} value={id}>{familia.alunos[indice]}</option>)}
            </select></label>}
            <label className="grid gap-1">Pacote<select className={campo} value={pacote} disabled={ocupado} onChange={(e) => selecionar(e.target.value)}>
                <option value="1">Aula Avulsa</option><option value="4">Pacote 4 Aulas</option><option value="8">Pacote 8 Aulas</option>
                <option value="12">Pacote 12 Aulas</option><option value="personalizado">Personalizado</option>
            </select></label>
            {pacote === 'personalizado' && <>
                <label className="grid gap-1">Quantidade de aulas<input required name="aulas" type="number" min={1} max={100} className={campo} /></label>
                <label className="grid gap-1">Valor pago em reais<input required name="valor" inputMode="decimal" className={campo} /></label>
            </>}
            <label className="grid gap-1">Competência<input type="month" name="mes" defaultValue={mes} required className={campo} /></label>
            <label className="grid gap-1">Forma de pagamento<select name="forma" className={campo}>
                {['Pix Presencial','Cartão de Crédito','Cartão de Débito','Dinheiro / Transferência'].map((forma) => <option key={forma}>{forma}</option>)}
            </select></label>
            <label className="grid gap-1">Observação opcional<textarea name="observacao" maxLength={250} className={campo} /></label>
            <button type="submit" disabled={ocupado} className="rounded-xl bg-[#38BDF8] px-3 py-2 font-bold text-slate-950 transition-all duration-150 hover:brightness-110 active:scale-[0.98] disabled:opacity-50">
                {ocupado ? 'Lançando…' : 'Confirmar lançamento'}
            </button>
        </form>}
    </>;
    if (onFechamento) {
        const total = valorConfirmado ?? (pacote === 'personalizado'
            ? Math.round(Number(valorDigitado.trim().replace(',', '.')) * 100)
            : avulso === null ? null : cotarPacote(Number(pacote), avulso).total);
        const valorBR = total === null ? 'Calculado ao confirmar' : (total / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        const nomePacote = pacote === 'personalizado' ? quantidade + ' aula(s) · Personalizado' : pacotesPix.find(p => p.aulas === Number(pacote))?.titulo;
        const alunoNome = familia?.alunos[familia.alunos_ids?.findIndex(id => Number(id) === alunoEscolhido) ?? -1];
        const botao = 'rounded-xl border border-current/15 px-4 py-2 text-sm font-semibold transition-colors hover:bg-sky-500/10 disabled:opacity-50';
        const principal = botao + ' bg-sky-700 text-white hover:bg-sky-800';
        const opcoes = [
            { titulo: 'Pix QR Code', valor: '', Icone: QrCode },
            { titulo: 'Pix Presencial', valor: 'Pix Presencial', Icone: Wallet },
            { titulo: 'Cartão de Crédito', valor: 'Cartão de Crédito', Icone: CreditCard },
            { titulo: 'Cartão de Débito', valor: 'Cartão de Débito', Icone: CreditCard },
            { titulo: 'Transferência / Outro', valor: 'Dinheiro / Transferência', Icone: Landmark },
        ];
        return <ModalFinanceiroAdminR4 titulo="Lançar Pacote de Aulas" escuro={escuro} fechar={fechar} ocupado={ocupado}>
            {sair => <>
                {!concluido && <ol className="grid grid-cols-3 gap-2 border-b border-current/10 pb-4 text-xs" aria-label="Etapas">
                    {['Aluno & Pacote', 'Pagamento', 'Revisão'].map((nome, indice) =>
                        <li key={nome} aria-current={etapa === indice + 1 ? 'step' : undefined} className="flex items-center gap-2">
                            <span className={'grid size-6 shrink-0 place-items-center rounded-full ' + (etapa >= indice + 1 ? 'bg-sky-700 text-white' : 'bg-current/10')}>{indice + 1}</span>{nome}
                        </li>)}
                </ol>}
                {erro && <p role="alert" className="rounded-xl bg-rose-500/10 p-3 text-sm">{erro}</p>}
                <AnimatePresence mode="wait" initial={false}>
                    <motion.div key={concluido ? 'sucesso' : etapa} initial={reduzir ? false : { opacity: 0, x: 8 }}
                        animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: reduzir ? 0 : 0.16 }}>
                        {concluido ? <div className="grid justify-items-center gap-3 py-4 text-center" role="status">
                            <CircleCheck size={40} className="text-emerald-500" aria-hidden="true" />
                            <h3 className="text-lg font-bold">Pacote Lançado com Sucesso!</h3>
                            {total !== null && <strong className="text-xl tabular-nums">{valorBR}</strong>}
                            <div className="flex flex-wrap justify-center gap-2">
                                <button type="button" className={botao} onClick={sair}>Fechar</button>
                                <button type="button" className={principal} disabled={!alunoEscolhido}
                                    onClick={() => onFechamento(alunoEscolhido, competencia)}>Ver Fechamento do Aluno</button>
                            </div>
                        </div> : etapa === 1 ? <form className="grid gap-3 text-sm" onSubmit={e => { e.preventDefault(); if (familia && alunoEscolhido) { avisar(''); setEtapa(2); } }}>
                            {!familia ? <>
                                <label className="grid gap-1">Buscar aluno ou responsável
                                    <input value={busca} className={campo} disabled={buscandoInicial} onChange={e => { buscar(e.target.value); listar([]); avisar(''); }} />
                                    {buscandoInicial && <span role="status" className="text-xs">Carregando aluno…</span>}
                                </label>
                                <ul className="grid max-h-40 gap-2 overflow-auto">{familias.map(item => <li key={item.id}>
                                    <button type="button" className={botao + ' w-full text-left'} onClick={() => {
                                        escolher(item); setAlunoEscolhido(Number(item.alunos_ids?.[0] ?? 0));
                                    }}>{item.nome}<small className="block opacity-75">{item.alunos.join(' · ')}</small></button>
                                </li>)}</ul>
                            </> : <>
                                <p className="flex justify-between gap-2">Carteira unificada · {familia.nome}
                                    <button type="button" className="underline" onClick={() => { escolher(null); setAlunoEscolhido(0); }}>Trocar</button>
                                </p>
                                <label className="grid gap-1">Aluno<select className={campo} required value={alunoEscolhido || ''} onChange={e => setAlunoEscolhido(Number(e.target.value))}>
                                    <option value="">Selecione</option>{familia.alunos_ids?.map((id, indice) => <option key={id} value={id}>{familia.alunos[indice]}</option>)}
                                </select></label>
                            </>}
                            <label className="grid gap-1">Pacote<select className={campo} value={pacote} onChange={e => selecionar(e.target.value)}>
                                {pacotesPix.map(p => <option key={p.aulas} value={p.aulas}>{p.titulo}</option>)}<option value="personalizado">Personalizado</option>
                            </select></label>
                            {pacote === 'personalizado' && <label className="grid gap-1">Quantidade de aulas<input type="number" min={1} max={100} required className={campo} value={quantidade} onChange={e => setQuantidade(e.target.value)} /></label>}
                            <div className="grid gap-1">Competência
                                <SeletorCompetenciaR4 valor={competencia} alterar={setCompetencia} escuro={escuro} />
                            </div>
                            <button type="submit" className={principal} disabled={!familia || !alunoEscolhido}>Continuar</button>
                        </form> : etapa === 2 ? <form className="grid gap-3 text-sm" onSubmit={e => {
                            e.preventDefault();
                            if (pacote === 'personalizado' && (!/^\d+(?:[.,]\d{1,2})?$/.test(valorDigitado.trim()) || !total || total > 10000000)) {
                                avisar('Informe um valor pago válido.'); return;
                            }
                            avisar(''); setEtapa(3);
                        }}>
                            <fieldset className="grid grid-cols-2 gap-2"><legend className="mb-2 font-semibold">Forma de pagamento</legend>
                                {opcoes.map(({ titulo, valor, Icone }) => <button key={titulo} type="button" className={botao + ' flex items-center gap-2 text-left ' + (forma === valor ? 'border-sky-500 bg-sky-500/10' : '')}
                                    disabled={!valor} aria-pressed={forma === valor} onClick={() => setForma(valor)}><Icone size={17} className="shrink-0" />{titulo}</button>)}
                            </fieldset>
                            <p className="text-xs opacity-75">Pix QR Code é conferido na fila de Créditos Pix.</p>
                            {pacote === 'personalizado' ? <label className="grid gap-1">Valor pago em reais
                                <input required inputMode="decimal" className={campo} value={valorDigitado} onChange={e => setValorDigitado(e.target.value)} />
                            </label> : <p>Valor do pacote · <strong>{valorBR}</strong></p>}
                            <label className="grid gap-1">Observação opcional<textarea maxLength={250} className={campo} value={observacao} onChange={e => setObservacao(e.target.value)} /></label>
                            <div className="flex justify-between gap-2"><button type="button" className={botao} onClick={() => { avisar(''); setEtapa(1); }}>Voltar</button><button className={principal}>Revisar</button></div>
                        </form> : <form onSubmit={e => void enviar(e)} className="grid gap-3 text-sm">
                            <input type="hidden" name="aulas" value={quantidade} /><input type="hidden" name="valor" value={valorDigitado} />
                            <input type="hidden" name="mes" value={competencia} /><input type="hidden" name="forma" value={forma} />
                            <input type="hidden" name="observacao" value={observacao} />
                            <dl className="divide-y divide-current/10 rounded-xl border border-current/15 px-4">
                                {[['Aluno', alunoNome], ['Carteira', familia?.nome], ['Pacote', nomePacote], ['Competência', formatarMesCompetencia(competencia)], ['Pagamento', forma], ['Valor', valorBR], ['Observação', observacao]].filter(([, valor]) => valor).map(([rotulo, valor]) =>
                                    <div key={rotulo} className="flex flex-wrap justify-between gap-2 py-2"><dt>{rotulo}</dt><dd className="min-w-0 break-all font-semibold">{valor}</dd></div>)}
                            </dl>
                            <div className="flex justify-between gap-2">
                                <button type="button" className={botao} disabled={ocupado} onClick={() => { avisar(''); setEtapa(2); }}>Voltar</button>
                                <button type="submit" className={principal} disabled={ocupado}>{ocupado ? 'Lançando…' : 'Confirmar lançamento'}</button>
                            </div>
                        </form>}
                    </motion.div>
                </AnimatePresence>
            </>}
        </ModalFinanceiroAdminR4>;
    }
    return inline ? <div className="space-y-3">{conteudo}</div> :
        <ModalCarteira titulo="Lançar Pacote de Aulas" escuro={escuro} fechar={fechar} ocupado={ocupado}>{conteudo}</ModalCarteira>;
}
