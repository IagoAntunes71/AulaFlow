'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ModalCarteira } from './portal/ModalCarteira';

type Familia = { id: number; nome: string; telefone: string; alunos: string[] };

export default function LaunchPackageModal({ mes, escuro, fechar, atualizar, inline = false }: {
    inline?: boolean; mes: string; escuro: boolean; fechar: () => void; atualizar: () => void;
}) {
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
        if (!familia || envio.current || concluido) return;
        const valores = new FormData(e.currentTarget);
        const valor = String(valores.get('valor') ?? '').trim().replace(',', '.');
        if (pacote === 'personalizado' && !/^\d+(\.\d{1,2})?$/.test(valor)) {
            avisar('Informe o valor pago em reais.'); return;
        }
        const dados = {
            conta: Number(familia.id), pacote, aulas: Number(valores.get('aulas')), pago: Math.round(Number(valor) * 100),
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
            concluir(true);
            atualizar();
        } catch (falha) { avisar(falha instanceof Error ? falha.message : 'Não foi possível lançar o pacote.'); }
        finally { envio.current = false; salvar(false); }
    }

    const conteudo = <>
        {erro && <p role="alert">{erro}</p>}
        {concluido ? <div className="space-y-3">
            <p role="status">Pacote creditado na carteira da família.</p>
            {inline && <button type="button" className="rounded-lg border border-slate-500/30 px-3 py-2 text-sm transition-colors hover:bg-sky-500/10"
                onClick={() => { concluir(false); escolher(null); buscar(''); listar([]); selecionar('1'); referencia.current = null; }}>Lançar outro pacote</button>}
        </div> : !familia ? <>
            <label className="grid gap-1 text-sm">Nome do responsável, aluno ou WhatsApp
                <input value={busca} className={campo} onChange={(e) => { buscar(e.target.value); listar([]); avisar(''); }} />
            </label>
            <ul className="grid gap-2">{familias.map((item) => <li key={item.id}>
                <button type="button" onClick={() => escolher(item)} className="w-full rounded-xl border border-slate-500/30 p-3 text-left transition-all duration-150 hover:border-sky-500/50 active:scale-[0.98]">
                    <strong>{item.nome} · {item.telefone}</strong><p className="text-xs">{item.alunos.join(' · ')}</p>
                </button>
            </li>)}</ul>
        </> : <form onSubmit={(e) => void enviar(e)} className="grid gap-3 text-sm">
            <p><strong>Carteira unificada</strong> · {familia.nome} <button type="button" className="underline" disabled={ocupado} onClick={() => escolher(null)}>Trocar</button></p>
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
    return inline ? <div className="space-y-3">{conteudo}</div> :
        <ModalCarteira titulo="Lançar Pacote de Aulas" escuro={escuro} fechar={fechar} ocupado={ocupado}>{conteudo}</ModalCarteira>;
}
