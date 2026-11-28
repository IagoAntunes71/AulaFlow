import { lerSessaoAdmin } from '@/lib/admin-auth';
import { EVENTOS_WHATSAPP, validarModelo, type EventoWhatsApp } from '@/lib/modelos-whatsapp';
import { lerModeloWhatsApp, salvarModeloWhatsApp } from '@/lib/modelos-whatsapp-db';

export async function GET() {
    if ((await lerSessaoAdmin())?.role !== 'admin') return Response.json({ error: 'Acesso restrito.' }, { status: 403 });
    try {
        const modelos = await Promise.all(EVENTOS_WHATSAPP.map(async (evento) => [evento, await lerModeloWhatsApp(evento, false)] as const));
        return Response.json(Object.fromEntries(modelos), { headers: { 'Cache-Control': 'private, no-store' } });
    } catch {
        return Response.json({ error: 'Não foi possível carregar os modelos. Confira a migração 007.' }, { status: 503 });
    }
}

export async function PUT(req: Request) {
    if ((await lerSessaoAdmin())?.role !== 'admin') return Response.json({ error: 'Acesso restrito.' }, { status: 403 });
    const dados = await req.json().catch(() => null);
    const evento = dados?.evento as EventoWhatsApp;
    if (!EVENTOS_WHATSAPP.includes(evento)) return Response.json({ error: 'Automação inválida.' }, { status: 400 });
    const erro = validarModelo(evento, dados.config);
    if (erro) return Response.json({ error: erro }, { status: 400 });
    try {
        const config = dados.config;
        await salvarModeloWhatsApp(evento, {
            ...config, antecedencia: evento === 'lembrete' ? config.antecedencia : 24,
            pausado: evento === 'lembrete' && config.pausado,
        });
        return Response.json(await lerModeloWhatsApp(evento, false));
    } catch {
        return Response.json({ error: 'Não foi possível salvar a automação.' }, { status: 503 });
    }
}
