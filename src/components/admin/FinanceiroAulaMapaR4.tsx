'use client';

import ModuleLoadingState from '@/components/ui/ModuleLoadingState';
import { useEffect, useState, type FormEvent } from 'react';
import { formatarDataBR } from './types';
import css from './DetalhesAula.module.css';

type Financeiro = {
    aluno_id: number | null;
    modelo_cobranca: 'pre_pago' | 'pos_pago';
    acompanhamento: boolean;
    cobertura: string | null;
    entrada: string;
    saida: string;
    convenio: string;
    status: string;
    valor: number;
    repasse: number;
    cobranca: { id: string; estado: 'pendente' | 'pago'; total: number;
        aulas: { id: string; data: string; materia: string }[] } | null;
};

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const centavos = (valor: number) => moeda.format(valor / 100);
const rotulos: Record<string, string> = { pendente: 'Em aberto', baixado: 'Pago', isento: 'Isento' };
const botao = css.primario + ' transition-all duration-150 ease-out hover:brightness-110 hover:shadow-md active:scale-[0.98]';

export default function FinanceiroAulaMapaR4({ id, onAtualizado }: { id: number; onAtualizado: () => Promise<void> }) {
    const [dados, setDados] = useState<Financeiro | null>(null);
    const [erro, setErro] = useState('');
    const [aviso, setAviso] = useState('');
    const [salvando, setSalvando] = useState(false);
    const [revisao, setRevisao] = useState(0);

    useEffect(() => {
        const controle = new AbortController();
        fetch('/api/financeiro-r4?aula=' + id, { signal: controle.signal, cache: 'no-store' }).then(async (res) => {
            const json = await res.json();
            if (!res.ok) throw new Error(json.error);
            if (!controle.signal.aborted) setDados(json);
        }).catch((e: Error) => { if (!controle.signal.aborted) setErro(e.message); });
        return () => controle.abort();
    }, [id, revisao]);

    async function baixar(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!dados || salvando) return;
        const cobranca = dados.cobranca;
        const form = new FormData(e.currentTarget);
        const destino = cobranca ? '/api/financeiro-r4' : '/api/admin/operacao';
        const payload = cobranca ? {
            acao: 'baixar', aluno: dados.aluno_id, id: Number(cobranca.id), valor: Number(cobranca.total),
            referencia: form.get('referencia'), dataPagamento: form.get('dataPagamento'),
        } : { ids: [id], campo: 'entrada', valor: 'baixado', somenteAulaDesvinculada: true };
        setSalvando(true);
        setErro('');
        setAviso('');
        try {
            const res = await fetch(destino, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
            });
            const json = await res.json();
            if (!res.ok || (!cobranca && json.total !== 1)) throw new Error(json.error || 'A aula não está disponível para baixa.');
            setAviso('Pagamento registrado.');
            setDados(null);
            setRevisao((n) => n + 1);
            await onAtualizado().catch(() => undefined);
        } catch (e) {
            setErro(e instanceof Error ? e.message : 'Não foi possível registrar o pagamento.');
            setRevisao((n) => n + 1);
        } finally {
            setSalvando(false);
        }
    }

    const vinculada = dados?.cobranca;
    const pago = vinculada?.estado === 'pago' || dados?.entrada === 'baixado' ||
        ['reservado','consumido','revisao'].includes(dados?.cobertura || '');
    const podeBaixarAvulsa = dados?.modelo_cobranca === 'pos_pago' && dados.entrada === 'pendente' &&
        !dados.acompanhamento && ['agendado','confirmado','pendente','reservado','realizado','concluido','desmarcado_com_cobranca'].includes(dados.status);

    return <div className={css.form}>
        {erro && <p className={css.erro} role="alert">{erro}</p>}
        {aviso && <p className={css.aviso} role="status">{aviso}</p>}
        {!dados && !erro && <ModuleLoadingState title="Carregando financeiro…..." compact />}
        {dados && <>
            <section className={css.financeiroBloco}>
                <header><strong>A receber</strong><b>{centavos(dados.acompanhamento ? 0 : dados.valor)}</b></header>
                <p>{pago ? 'Pago ou coberto por crédito' : rotulos[dados.entrada]} · {dados.modelo_cobranca === 'pre_pago' ? 'Pré-pago' : 'Pós-pago'}</p>
                {dados.convenio && <p>Convênio: {dados.convenio}</p>}
                {vinculada && <div>
                    <strong>Cobrança #{vinculada.id} · {centavos(vinculada.total)}</strong>
                    <ul className="mt-2 max-h-28 overflow-auto text-xs">{vinculada.aulas.map((aula) =>
                        <li key={aula.id}>{formatarDataBR(aula.data)} · {aula.materia}</li>)}</ul>
                </div>}
                {!pago && (vinculada?.estado === 'pendente' || (!vinculada && podeBaixarAvulsa)) && <form className="grid gap-3" onSubmit={baixar}>
                    {vinculada ? <>
                        <label>Referência do pagamento<input name="referencia" required maxLength={120} /></label>
                        <label>Data do recebimento<input name="dataPagamento" type="date" required /></label>
                    </> : <p className="text-xs">O recebimento será registrado nesta aula, na Recepção.</p>}
                    <button className={botao} type="submit" disabled={salvando}>{salvando ? 'Registrando…' :
                        vinculada ? `Confirmar pagamento de ${centavos(vinculada.total)}` : 'Marcar aula como paga'}</button>
                </form>}
                {!pago && !vinculada && dados.modelo_cobranca === 'pre_pago' && <p>Crie ou vincule uma cobrança em Pix, créditos e fechamento para dar baixa.</p>}
            </section>
            <section className={css.financeiroBloco}>
                <header><strong>Repasse ao professor</strong><b>{centavos(dados.repasse)}</b></header>
                <p>{rotulos[dados.saida]}</p>
            </section>
        </>}
    </div>;
}
