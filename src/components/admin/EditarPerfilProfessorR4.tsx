'use client';

import { InlineLoadingState } from '@/components/ui/ModuleLoadingState';
import { useEffect, useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { obterAgoraBahia } from '@/lib/horarios-reforco';
import type { PerfilAdmin } from './types';

const rota = '/api/admin/perfis/meu-professor';
const movimento = 'transition-all duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none';
const campos = [
    { nome: 'nome', rotulo: 'Nome completo', tipo: 'text', autocomplete: 'name', max: 150 },
    { nome: 'data_nascimento', rotulo: 'Data de nascimento', tipo: 'date', autocomplete: 'bday', max: undefined },
    { nome: 'telefone', rotulo: 'Telefone', tipo: 'tel', autocomplete: 'tel', max: 24 },
    { nome: 'email', rotulo: 'E-mail', tipo: 'email', autocomplete: 'email', max: 254 },
    { nome: 'cpf', rotulo: 'CPF', tipo: 'text', autocomplete: 'off', max: 14 },
] as const;

type Campos = Record<(typeof campos)[number]['nome'], string>;

function valoresFormulario(perfil: Partial<Campos>): Campos {
    return {
        nome: perfil.nome ?? '',
        email: perfil.email ?? '',
        data_nascimento: perfil.data_nascimento ?? '',
        telefone: perfil.telefone ?? '',
        cpf: perfil.cpf ?? '',
    };
}

export default function EditarPerfilProfessorR4({ onSalvo }: {
    onSalvo: (perfil: PerfilAdmin) => void;
}) {
    const [perfil, setPerfil] = useState<Campos | null>(null);
    const [aviso, setAviso] = useState<{ texto: string; erro?: boolean } | null>(null);
    const [salvando, setSalvando] = useState(false);
    const [tentativa, setTentativa] = useState(0);

    useEffect(() => {
        const pedido = new AbortController();
        async function carregar() {
            try {
                const resposta = await fetch(rota, { signal: pedido.signal, cache: 'no-store' });
                const dados = await resposta.json();
                if (!resposta.ok) throw new Error(dados.error);
                if (!pedido.signal.aborted) setPerfil(valoresFormulario(dados.perfil));
            } catch (falha) {
                if (!pedido.signal.aborted) setAviso({
                    texto: falha instanceof Error ? falha.message : 'Não foi possível carregar seu perfil.',
                    erro: true,
                });
            }
        }
        void carregar();
        return () => pedido.abort();
    }, [tentativa]);

    async function salvar(evento: FormEvent<HTMLFormElement>) {
        evento.preventDefault();
        if (!perfil || salvando) return;
        setAviso(null);
        setSalvando(true);
        try {
            const resposta = await fetch(rota, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(perfil),
            });
            const dados = await resposta.json();
            if (!resposta.ok) throw new Error(dados.error);
            setPerfil(valoresFormulario(dados.perfil));
            onSalvo(dados.perfilAtual);
            setAviso({ texto: 'Perfil atualizado.' });
        } catch (falha) {
            setAviso({ texto: falha instanceof Error ? falha.message : 'Não foi possível salvar seu perfil.', erro: true });
        } finally {
            setSalvando(false);
        }
    }

    return <>
        {perfil ? <form onSubmit={salvar} className="flex flex-col">
            <fieldset disabled={salvando} className="grid min-w-0 gap-4 sm:grid-cols-2">
                {campos.map(({ nome, rotulo, tipo, autocomplete, max }) => <label key={nome} className="grid min-w-0 gap-1.5 text-sm font-semibold">
                    {rotulo}
                    <input name={nome} type={tipo} autoComplete={autocomplete} maxLength={max}
                        readOnly={nome === 'nome' || nome === 'email'}
                        inputMode={nome === 'cpf' ? 'numeric' : undefined}
                        min={tipo === 'date' ? '1900-01-01' : undefined}
                        max={tipo === 'date' ? obterAgoraBahia().dataISO : undefined}
                        value={perfil[nome]}
                        onChange={(evento) => setPerfil({ ...perfil, [nome]: evento.target.value })}
                        className="min-h-11 w-full min-w-0 rounded-xl border border-[var(--linha)] bg-[var(--perfil-card)] px-3 py-2 text-base font-normal text-[var(--perfil-texto)] transition-all duration-150 focus:ring-2 focus:ring-sky-500/30 motion-reduce:transition-none" />
                </label>)}
            </fieldset>
            <p className="mt-3 text-sm text-[var(--muted)]">Para alterar nome ou e-mail, fale com o atendimento.</p>
            <button type="submit" disabled={salvando}
                className={`mt-7 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--perfil-acao)] px-4 text-sm font-bold text-[var(--perfil-acao-texto)] hover:brightness-110 hover:shadow-md disabled:opacity-60 ${movimento}`}>
                <Save size={17} aria-hidden="true" /> {salvando ? 'Salvando…' : 'Salvar Alterações'}
            </button>
        </form> : !aviso && <InlineLoadingState title="Carregando perfil…" />}
        {aviso && <p className="mt-3 text-sm" role={aviso.erro ? 'alert' : 'status'}>
            {aviso.texto} {!perfil && <button type="button" className={movimento} onClick={() => {
                setAviso(null);
                setTentativa((valor) => valor + 1);
            }}>Tentar novamente</button>}
        </p>}
    </>;
}
