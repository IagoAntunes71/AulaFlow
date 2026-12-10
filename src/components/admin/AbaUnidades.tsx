'use client';
import { useLayoutR4 } from './EditorLayoutR4';
import { useTextoR4 } from '@/components/TextosInterfaceR4';
import { Building2 } from 'lucide-react';
import MatrizProfessoresUnidades from './MatrizProfessoresUnidades';
import { TemaClasses, UnidadeAdmin } from './types';

export default function AbaUnidades({
                                        unidades,
                                        classes,
                                        onRecarregarDadosAction,
                                    }: {
    unidades: UnidadeAdmin[];
    classes: TemaClasses;
    onRecarregarDadosAction: () => Promise<void>;
}) {
    const layout = useLayoutR4();
    const textoR4 = useTextoR4();
    const { clsCard, clsSubCard, clsTitulo } = classes;

    return (
        <div className="space-y-6">
            <section {...layout?.item("unidades_vinculo", "unidades", "Unidades")} className={`border rounded-2xl p-6 space-y-4 max-w-4xl ${clsCard}`}>
                <h3
                    className={`text-sm font-bold flex items-center gap-2 ${clsTitulo}`}
                >
                    <Building2 className="w-4 h-4 text-[#1496A1]" />{textoR4("Unidades de atendimento")}</h3>

                <ul className="space-y-3">
                    {unidades.map((unidade) => (
                        <li
                            key={unidade.id}
                            className={`flex flex-wrap items-center justify-between gap-3 border rounded-xl p-4 ${clsSubCard}`}
                        >
                            <span className={`font-bold text-sm ${clsTitulo}`}>{unidade.nome}</span>
                            <span className={`text-xs ${classes.clsSubtexto}`}>
                                {unidade.ativa === false ? 'Inativa' : 'Ativa'}
                            </span>
                        </li>
                    ))}
                </ul>
            </section>

            <MatrizProfessoresUnidades
                classes={classes}
                onAlteradoAction={onRecarregarDadosAction}
            />
        </div>
    );
}
