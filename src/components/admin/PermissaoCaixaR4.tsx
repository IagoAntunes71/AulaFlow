'use client';

import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useOperacaoR4 } from './OperacaoPainelR4';

export default function PermissaoCaixaR4({ classe }: { classe: string }) {
    const { cfg, setCfg, carregado, erro } = useOperacaoR4();
    const reduzir = useReducedMotion();
    const [alteracoes, setAlteracoes] = useState<{ atendimento: boolean; professor: boolean }>();
    const [salvando, setSalvando] = useState(false);
    const [mensagem, setMensagem] = useState('');
    const atual = alteracoes ?? {
        atendimento: cfg.permissoes.atendimento.fluxoCaixa,
        professor: cfg.permissoes.professor.fluxoCaixa,
    };

    async function salvar() {
        setSalvando(true);
        setMensagem('');
        try {
            const r = await fetch('/api/admin/operacao', {
                method: 'PUT', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ escopo: 'fluxo-caixa', ...atual }),
            });
            const dados = await r.json();
            if (!r.ok) throw new Error(dados.error);
            setCfg(dados.cfg);
            setAlteracoes(undefined);
            setMensagem('Permissões salvas.');
        } catch (e) {
            setMensagem((e as Error).message);
        } finally {
            setSalvando(false);
        }
    }

    return <motion.section initial={reduzir ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
        className={'space-y-3 rounded-xl border p-4 ' + classe}>
        <h3 className="text-sm font-bold">Acesso ao Fluxo de Caixa</h3>
        {carregado ? <>
            <div className="flex flex-wrap gap-4">
                {([['atendimento', 'Atendimento'], ['professor', 'Professor']] as const).map(([role, nome]) =>
                    <label className="flex items-center gap-2 text-sm" key={role}>
                        <input type="checkbox" className="accent-sky-600" checked={atual[role]} disabled={salvando}
                            onChange={e => setAlteracoes({ ...atual, [role]: e.target.checked })} />{nome}
                    </label>)}
            </div>
            <button type="button" className="r4-acao rounded-lg px-3 py-2 text-xs font-bold motion-safe:transition-colors disabled:opacity-50"
                disabled={!alteracoes || salvando} onClick={() => void salvar()}>{salvando ? 'Salvando…' : 'Salvar permissões'}</button>
            {mensagem && <p role="status" className="text-xs">{mensagem}</p>}
        </> : <p role="status" className="text-xs">{erro || 'Carregando permissões…'}</p>}
    </motion.section>;
}

