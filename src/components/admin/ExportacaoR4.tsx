'use client';

import { useRef, useState } from 'react';
import { ArrowRight, Download, FileSpreadsheet, X } from 'lucide-react';
import { ARQUIVOS_R4 } from '@/lib/exportacao-r4';

type Arquivo = keyof typeof ARQUIVOS_R4;
const botao = 'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none';

export default function ExportacaoR4({ className }: { className: string }) {
    const dialogo = useRef<HTMLDialogElement>(null);
    const [tipo, setTipo] = useState<Arquivo>('aulas');
    const [baixando, setBaixando] = useState(false);
    const [erro, setErro] = useState('');

    async function baixar() {
        setBaixando(true);
        setErro('');
        try {
            const resposta = await fetch('/api/admin/exportacao-r4?tipo=' + tipo);
            if (!resposta.ok) {
                const dados = await resposta.json().catch(() => null);
                throw new Error(dados?.error || 'Não foi possível baixar o arquivo.');
            }
            const url = URL.createObjectURL(await resposta.blob());
            const link = document.createElement('a');
            link.href = url;
            link.download = 'r4-' + tipo + '.csv';
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
        } catch (error) {
            setErro(error instanceof Error ? error.message : 'Não foi possível baixar o arquivo.');
        } finally {
            setBaixando(false);
        }
    }

    return <>
        <button type="button" className={className + ' text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-sky-500/40 active:scale-[0.98] motion-reduce:transition-none motion-reduce:hover:translate-y-0'}
            onClick={() => { setErro(''); dialogo.current?.showModal(); }}>
            <span className="flex items-center justify-between gap-2"><FileSpreadsheet size={17} /><ArrowRight size={15} /></span>
            <strong>Exportação e auditoria</strong>
            <small>Baixar dados da Agenda em CSV</small>
        </button>
        <dialog ref={dialogo} aria-labelledby="r4-exportacao-titulo"
            className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-auto rounded-2xl border border-[var(--r4-borda)] bg-[var(--r4-painel)] text-[var(--r4-leitura)] shadow-2xl backdrop:bg-slate-950/65 transition-all duration-150 ease-out open:scale-100 open:opacity-100 starting:open:scale-95 starting:open:opacity-0 motion-reduce:transition-none">
            <header className="flex items-center justify-between gap-3 border-b border-[var(--r4-borda)] p-4">
                <h2 id="r4-exportacao-titulo" className="text-lg font-semibold">Exportação e auditoria</h2>
                <button className={botao} type="button" aria-label="Fechar" onClick={() => dialogo.current?.close()}><X size={18} /></button>
            </header>
            <div className="space-y-3 p-4">
                <label htmlFor="r4-exportacao-arquivo" className="block text-sm font-semibold">Arquivo</label>
                <select id="r4-exportacao-arquivo" value={tipo} disabled={baixando}
                    onChange={(event) => { setTipo(event.target.value as Arquivo); setErro(''); }}
                    className="w-full rounded-lg border border-[var(--r4-borda)] bg-[var(--r4-painel)] p-2.5 text-sm transition-all duration-150 focus:ring-2 focus:ring-sky-500/30">
                    {Object.entries(ARQUIVOS_R4).map(([chave, arquivo]) => <option key={chave} value={chave}>{arquivo.titulo}</option>)}
                </select>
                {tipo === 'anexos' && <p className="text-sm">Inclui o ID da aula, o nome e o tamanho de cada anexo.</p>}
                {tipo === 'auditoria' && <p className="text-sm">Inclui as alterações registradas a partir da instalação da etapa 6.</p>}
                {erro && <p role="alert" className="text-sm font-semibold">{erro}</p>}
            </div>
            <footer className="flex justify-end border-t border-[var(--r4-borda)] p-4">
                <button type="button" className={botao + ' r4-acao hover:brightness-110 hover:shadow-md disabled:opacity-50'}
                    disabled={baixando} onClick={baixar}>
                    <Download size={16} /> {baixando ? 'Baixando…' : 'Baixar CSV'}
                </button>
            </footer>
        </dialog>
    </>;
}
