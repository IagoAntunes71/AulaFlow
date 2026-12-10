'use client';

import { useEffect } from 'react';
import { tituloAbaR4 } from './titulos-abas-r4';

export function useTituloAbaR4(rotulo: string | undefined) {
    useEffect(() => {
        if (!rotulo) return;
        document.title = tituloAbaR4(rotulo);
    }, [rotulo]);
}
