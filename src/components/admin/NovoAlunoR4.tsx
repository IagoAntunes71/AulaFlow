'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, UserRound, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { SERIES_ESCOLARES } from '@/lib/cliente-helpers';
import { comprimirImagemAvatar } from './types';
import css from './NovoAlunoR4.module.css';

type Cadastro = {
    nome_aluno: string;
    colegio_nome: string;
    serie: string;
    foto_ficha?: string;
};

const formatos = ['image/jpeg', 'image/png', 'image/webp'];
const interacao = 'transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out motion-safe:active:scale-[0.98]';

export default function NovoAlunoR4({ colegios, fechar, cadastrar }: {
    colegios: string[];
    fechar: () => void;
    cadastrar: (cadastro: Cadastro) => Promise<void>;
}) {
    const dialogo = useRef<HTMLDialogElement>(null);
    const seletor = useRef<HTMLInputElement>(null);
    const [foto, setFoto] = useState<File>();
    const [previa, setPrevia] = useState<string>();
    const [erroFoto, setErroFoto] = useState('');
    const [erro, setErro] = useState('');
    const [ocupado, setOcupado] = useState(false);
    const reduzido = useReducedMotion();

    useEffect(() => {
        const elemento = dialogo.current;
        elemento?.showModal();
        return () => elemento?.close();
    }, []);

    useEffect(() => {
        if (!foto) return;
        const url = URL.createObjectURL(foto);
        setPrevia(url);
        return () => URL.revokeObjectURL(url);
    }, [foto]);

    async function enviar(evento: FormEvent<HTMLFormElement>) {
        evento.preventDefault();
        if (ocupado) return;
        const dados = new FormData(evento.currentTarget);
        const nome = String(dados.get('nome_aluno') ?? '').trim();
        if (nome.length < 2) {
            setErro('Informe o nome completo do aluno.');
            return;
        }

        setOcupado(true);
        setErro('');
        try {
            await cadastrar({
                nome_aluno: nome,
                colegio_nome: String(dados.get('colegio_nome') ?? ''),
                serie: String(dados.get('serie') ?? ''),
                foto_ficha: foto ? await comprimirImagemAvatar(foto) : undefined,
            });
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Não foi possível cadastrar o aluno.');
        } finally {
            setOcupado(false);
        }
    }

    return <dialog ref={dialogo} className={css.dialogo + ' font-sans antialiased'} aria-labelledby="novo-aluno-titulo"
        onCancel={evento => { evento.preventDefault(); if (!ocupado) fechar(); }}>
        <motion.div initial={reduzido ? false : { opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={reduzido ? { duration: 0 } : { type: 'spring', stiffness: 410, damping: 34 }}>
            <header className={css.cabecalho}>
                <h2 id="novo-aluno-titulo">Novo aluno</h2>
                <button type="button" aria-label="Fechar" disabled={ocupado} onClick={fechar}
                    className={css.fechar + ' ' + interacao}><X size={19} aria-hidden="true" /></button>
            </header>
            <form className={css.corpo} onSubmit={enviar} aria-busy={ocupado}>
                <div className={css.foto}>
                    <div className={css.avatar} aria-hidden="true">
                        {previa ?
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={previa} alt="" /> : <UserRound size={36} strokeWidth={1.4} />}
                        <span><Plus size={14} /></span>
                    </div>
                    <strong>Foto do aluno</strong>
                    <small>Opcional • Máx. 1MB</small>
                    <input ref={seletor} type="file" hidden accept={formatos.join(',')} disabled={ocupado}
                        onChange={evento => {
                            const arquivo = evento.currentTarget.files?.[0];
                            evento.currentTarget.value = '';
                            if (!arquivo) return;
                            if (!formatos.includes(arquivo.type) || !arquivo.size || arquivo.size > 1_000_000) {
                                setErroFoto('Use uma foto JPEG, PNG ou WebP de até 1 MB.');
                                return;
                            }
                            setErroFoto('');
                            setFoto(arquivo);
                        }} />
                    <button type="button" disabled={ocupado} className={css.outline + ' ' + interacao}
                        onClick={() => seletor.current?.click()}>{foto ? 'Trocar foto' : 'Adicionar Foto'}</button>
                    {foto && <button type="button" disabled={ocupado} className={css.remover + ' ' + interacao}
                        onClick={() => { setFoto(undefined); setPrevia(undefined); setErroFoto(''); }}>Remover foto</button>}
                    {erroFoto && <p className={css.erro} role="alert">{erroFoto}</p>}
                </div>
                <div className={css.dados}>
                    <label>Nome completo <span aria-hidden="true">*</span>
                        <input name="nome_aluno" required minLength={2} maxLength={180} autoFocus disabled={ocupado} />
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                        <label>Colégio<select name="colegio_nome" defaultValue="" disabled={ocupado}>
                            <option value="">Selecionar</option>
                            {[...new Set(colegios)].map(nome => <option key={nome}>{nome}</option>)}
                        </select></label>
                        <label>Série<select name="serie" defaultValue="" disabled={ocupado}>
                            <option value="">Selecionar</option>
                            {SERIES_ESCOLARES.map(serie => <option key={serie}>{serie}</option>)}
                        </select></label>
                    </div>
                    {erro && <p className={css.erro} role="alert">{erro}</p>}
                    <footer className="mt-6 flex flex-wrap justify-end gap-3">
                        <button type="button" className={css.outline + ' ' + interacao} disabled={ocupado}
                            onClick={fechar}>Cancelar</button>
                        <button type="submit" className={css.salvar + ' ' + interacao} disabled={ocupado}>
                            {ocupado ? 'Salvando…' : 'Salvar Aluno'}
                        </button>
                    </footer>
                </div>
            </form>
        </motion.div>
    </dialog>;
}
