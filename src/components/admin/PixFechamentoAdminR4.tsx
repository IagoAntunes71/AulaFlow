'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import FinanceiroR4 from '../FinanceiroR4';

function ConteudoPixFechamento({ escuro }: { escuro: boolean }) {
    const query = useSearchParams();
    const id = Number(query.get('aluno'));
    const aluno = Number.isSafeInteger(id) && id > 0 ? id : 0;
    return <FinanceiroR4 key={aluno} pagina escuro={escuro} alunoInicial={aluno} />;
}

export default function PixFechamentoAdminR4({ escuro }: { escuro: boolean }) {
    return <Suspense fallback={<p role="status">Carregando financeiro…</p>}>
        <ConteudoPixFechamento escuro={escuro} />
    </Suspense>;
}
