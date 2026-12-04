'use client';

import { useEffect, useState } from 'react';
import ComunicadoCoordenacaoR4, { type Comunicado } from '../ComunicadoCoordenacaoR4';

const rota = '/api/admin/avisos-coordenacao';

export default function ComunicadosProfessorR4() {
    const [aviso, setAviso] = useState<Comunicado | null>(null);
    const [revisao, revisar] = useState(0);
    const [erro, setErro] = useState('');
    useEffect(() => {
        if (aviso) return;
        const controlador = new AbortController();
        async function consultar() {
            if (document.visibilityState === 'hidden') return;
            try {
                const res = await fetch(rota, { cache: 'no-store', signal: controlador.signal });
                if (res.ok) {
                    const dados = await res.json();
                    if (!controlador.signal.aborted) setAviso(dados.aviso ?? null);
                }
            } catch { /* A próxima consulta tenta novamente. */ }
        }
        void consultar();
        const timer = setInterval(consultar, 30000);
        document.addEventListener('visibilitychange', consultar);
        return () => {
            controlador.abort();
            clearInterval(timer);
            document.removeEventListener('visibilitychange', consultar);
        };
    }, [aviso, revisao]);

    if (!aviso) return null;
    return <ComunicadoCoordenacaoR4 key={aviso.id} aviso={aviso} erro={erro} confirmar={async () => {
        setErro('');
        try {
            const res = await fetch(rota, { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ acao: 'ler', id: aviso.id }) });
            if (!res.ok) throw new Error();
            setAviso(null);
            revisar(valor => valor + 1);
        } catch { setErro('Não foi possível registrar a leitura. Tente novamente.'); }
    }} />;
}
