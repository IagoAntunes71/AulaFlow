import { sql } from '@/lib/db';
import { modeloPadrao, numeroPiloto, renderizarModelo, validarModelo, type EventoWhatsApp, type ModeloWhatsApp } from './modelos-whatsapp';

export async function lerModeloWhatsApp(evento: EventoWhatsApp, tolerarFalha = true): Promise<ModeloWhatsApp> {
    try {
        const [linha] = await sql`SELECT modelo, modo, telefone_piloto, antecedencia, pausado
            FROM r4_modelos_whatsapp WHERE evento = ${evento}` as ModeloWhatsApp[];
        return linha && !validarModelo(evento, linha) ? linha : modeloPadrao(evento);
    } catch (erro) {
        if (!tolerarFalha) throw erro;
        return modeloPadrao(evento);
    }
}

export function personalizarWhatsApp(config: ModeloWhatsApp, telefone: string, valores: Parameters<typeof renderizarModelo>[1]) {
    if (config.modo === 'padrao' || (config.modo === 'piloto' &&
        (!config.telefone_piloto || numeroPiloto(telefone) !== config.telefone_piloto))) return undefined;
    return renderizarModelo(config.modelo, valores);
}

export async function salvarModeloWhatsApp(evento: EventoWhatsApp, modelo: ModeloWhatsApp) {
    await sql`INSERT INTO r4_modelos_whatsapp (evento,modelo,modo,telefone_piloto,antecedencia,pausado)
        VALUES (${evento},${modelo.modelo.trim()},${modelo.modo},${numeroPiloto(modelo.telefone_piloto)},${modelo.antecedencia},${modelo.pausado})
        ON CONFLICT (evento) DO UPDATE SET modelo=excluded.modelo, modo=excluded.modo, telefone_piloto=excluded.telefone_piloto,
            antecedencia=excluded.antecedencia, pausado=excluded.pausado, atualizado_em=now()`;
}
