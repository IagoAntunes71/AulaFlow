import { notFound, redirect } from 'next/navigation';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import { MODULOS_ADMIN, moduloAdminRetirado, podeAcessarModulo } from '@/lib/admin-navegacao';
import PainelAdmin from '@/components/admin/PainelAdmin';

import { rotulosAbasAdmin, tituloAbaR4 } from '@/lib/titulos-abas-r4';

export async function generateMetadata({ params }: { params: Promise<{ modulo: string }> }) {
    const { modulo } = await params;
    const pagina = MODULOS_ADMIN.find((item) => item === modulo);
    return { title: tituloAbaR4(pagina ? rotulosAbasAdmin[pagina] : 'Equipe') };
}

export const dynamic = 'force-dynamic';

export default async function PaginaModulo({ params }: { params: Promise<{ modulo: string }> }) {
    const { modulo } = await params;
    if (moduloAdminRetirado(modulo)) redirect(modulo === 'agendamentos' ? '/admin/recepcao' : '/admin/configuracoes');
    if (modulo === 'solicitacoes-bloqueio') redirect('/admin/mapa');
    const pagina = MODULOS_ADMIN.find((item) => item === modulo);
    if (!pagina) notFound();
    const sessao = await lerSessaoAdmin();
    if (!sessao || !podeAcessarModulo(sessao.role, pagina)) redirect('/admin');
    return <PainelAdmin sessaoInicial={sessao} pagina={pagina} />;
}
