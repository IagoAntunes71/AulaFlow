import { BookOpen, CircleCheck, Paperclip, Pin, Target } from 'lucide-react';

export const setaFeedback = { type: 'spring', stiffness: 380, damping: 30 } as const;

const secoes = {
    'conteúdo trabalhado': { nome: 'Conteúdo Trabalhado', Icone: BookOpen, estilo: 'bg-sky-500/5' },
    desempenho: { nome: 'Desempenho', Icone: CircleCheck, estilo: 'border-s-4 border-s-emerald-500/60 bg-emerald-500/8' },
    'pontos de atenção': { nome: 'Pontos de Atenção', Icone: Target, estilo: 'border-s-4 border-sky-500/60 bg-sky-500/8' },
    recomendação: { nome: 'Recomendação', Icone: Pin, estilo: 'bg-sky-500/5' },
    'entrega de material': { nome: 'Entrega de Material', Icone: Paperclip, estilo: 'bg-[var(--editorial-raised)]' },
};

export function RegistroFeedback({ texto }: { texto: string }) {
    const blocos: { secao?: keyof typeof secoes; linhas: string[] }[] = [{ linhas: [] }];
    for (const linha of texto.split(/\r?\n/)) {
        const titulo = linha.match(/^\s*\**\s*[^\p{L}]*?(conteúdo trabalhado|desempenho|pontos de atenção|recomendação|entrega de material)(?=\s*(?:[*:]|$))\s*[*:]*\s*(.*)$/iu);
        if (titulo) {
            blocos.push({ secao: titulo[1].toLocaleLowerCase('pt-BR') as keyof typeof secoes, linhas: [titulo[2]] });
        } else {
            blocos[blocos.length - 1].linhas.push(linha);
        }
    }

    return <div className="grid gap-3">
        {blocos.map(({ secao, linhas }, indice) => {
            const conteudo = linhas.join('\n').trim();
            if (!secao) return conteudo && <p key={indice} className="whitespace-pre-wrap break-words text-sm leading-relaxed">{conteudo}</p>;
            const { nome, Icone, estilo } = secoes[secao];
            return <section key={indice} className={`rounded-xl border border-[var(--editorial-line)] p-3 ${estilo}`}>
                <h5 className="flex items-center gap-2 text-sm font-semibold">
                    <span className="grid size-8 place-items-center rounded-lg bg-sky-500/10 text-[var(--editorial-accent)]"><Icone size={16} aria-hidden="true" /></span>
                    {nome}
                </h5>
                {conteudo && <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">{conteudo}</p>}
            </section>;
        })}
    </div>;
}
