'use client';

import MatrizProfessoresUnidades from './MatrizProfessoresUnidades';
import type { TemaClasses } from './types';

export default function AbaUnidades({
    classes,
    onRecarregarDadosAction,
}: {
    classes: TemaClasses;
    onRecarregarDadosAction: () => Promise<void>;
}) {
    return (
        <MatrizProfessoresUnidades
            classes={classes}
            onAlteradoAction={onRecarregarDadosAction}
        />
    );
}
