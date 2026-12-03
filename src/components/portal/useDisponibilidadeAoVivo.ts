'use client';

import { useEffect } from 'react';

export default function useDisponibilidadeAoVivo(
    definirAberto: (valor: boolean) => void,
    definirMotivo: (valor: string | null) => void,
) {
    useEffect(() => {
        const controle = new AbortController();
        let consultando = false;
        async function consultar() {
            if (document.hidden || consultando) return;
            consultando = true;
            try {
                const resposta = await fetch('/api/disponibilidade', { cache: 'no-store', signal: controle.signal });
                if (!resposta.ok) return;
                const dados = await resposta.json();
                if (controle.signal.aborted || typeof dados.sistemaAberto !== 'boolean') return;
                definirAberto(dados.sistemaAberto);
                definirMotivo(typeof dados.motivoFechado === 'string' ? dados.motivoFechado : null);
            } catch {} finally { consultando = false; }
        }
        const timer = window.setInterval(consultar, 30000);
        document.addEventListener('visibilitychange', consultar);
        window.addEventListener('pageshow', consultar);
        return () => {
            controle.abort();
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', consultar);
            window.removeEventListener('pageshow', consultar);
        };
    }, [definirAberto, definirMotivo]);
}
