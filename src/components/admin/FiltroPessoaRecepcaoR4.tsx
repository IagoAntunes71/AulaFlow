'use client';

import { useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { UserRound, X } from 'lucide-react';
import css from './RecepcaoR4.module.css';

type Pessoa = { id: number; nome: string; detalhe: string };

function normalizar(texto: string) {
    return texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
}

export default function FiltroPessoaRecepcaoR4({ rotulo, valor, selecionar, opcoes }: {
    rotulo: string;
    valor: string;
    selecionar: (nome: string) => void;
    opcoes: Pessoa[];
}) {
    const id = useId();
    const campo = useRef<HTMLInputElement>(null);
    const reduzir = useReducedMotion();
    const [busca, setBusca] = useState<string | null>(null);
    const [indice, setIndice] = useState(-1);
    const termo = normalizar(busca?.trim() ?? '');
    const aberto = busca !== null && termo.length > 0;
    const sugestoes = aberto ? opcoes.filter(p => normalizar(p.nome).includes(termo)).slice(0, 10) : [];
    const ativo = sugestoes[indice];

    function fechar() {
        setBusca(null);
        setIndice(-1);
    }

    function escolher(pessoa: Pessoa) {
        selecionar(pessoa.nome);
        fechar();
    }

    return <div className={css.autocomplete}>
        <label htmlFor={id}>{rotulo}</label>
        <div className={css.campoFiltro} data-com-icone>
            <UserRound size={14} strokeWidth={1.5} aria-hidden="true" />
            <input ref={campo} id={id} role="combobox" autoComplete="off" aria-autocomplete="list"
                aria-expanded={aberto} aria-controls={aberto ? id + '-lista' : undefined}
                aria-activedescendant={ativo ? id + '-opcao-' + ativo.id : undefined}
                placeholder={'Buscar ' + rotulo.toLowerCase()} value={busca ?? valor}
                onChange={evento => { setBusca(evento.target.value); setIndice(-1); }}
                onBlur={fechar}
                onKeyDown={evento => {
                    if (evento.key === 'Escape' && busca !== null) {
                        evento.preventDefault();
                        fechar();
                    } else if (evento.key === 'Enter' && ativo) {
                        evento.preventDefault();
                        escolher(ativo);
                    } else if (sugestoes.length && (evento.key === 'ArrowDown' || evento.key === 'ArrowUp')) {
                        evento.preventDefault();
                        const proximo = evento.key === 'ArrowDown'
                            ? (indice + 1) % sugestoes.length
                            : (indice <= 0 ? sugestoes.length - 1 : indice - 1);
                        setIndice(proximo);
                        document.getElementById(id + '-opcao-' + sugestoes[proximo].id)?.scrollIntoView({ block: 'nearest' });
                    }
                }} />
            {(valor || busca) && <button type="button" aria-label={'Limpar ' + rotulo}
                onMouseDown={evento => evento.preventDefault()}
                onClick={() => { selecionar(''); fechar(); campo.current?.focus(); }}><X size={14} /></button>}
        </div>
        <AnimatePresence>
            {aberto && <motion.div className={css.sugestoes}
                initial={reduzir ? false : { opacity: 0, y: -3 }}
                animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                transition={{ duration: reduzir ? 0 : 0.15 }}>
                <ul id={id + '-lista'} role="listbox" aria-label={'Sugestões de ' + rotulo.toLowerCase()}>
                    {sugestoes.map((pessoa, posicao) => <li key={pessoa.id}
                        id={id + '-opcao-' + pessoa.id} role="option" aria-selected={posicao === indice}
                        onMouseDown={evento => evento.preventDefault()} onClick={() => escolher(pessoa)}>
                        <strong>{pessoa.nome}</strong>
                        {pessoa.detalhe && <small>{pessoa.detalhe}</small>}
                    </li>)}
                </ul>
                {!sugestoes.length && <p role="status">Nenhum resultado encontrado.</p>}
            </motion.div>}
        </AnimatePresence>
    </div>;
}
