import { lerSessaoAdmin } from '@/lib/admin-auth';
import PainelAdmin from '@/components/admin/PainelAdmin';

import { tituloAbaR4 } from '@/lib/titulos-abas-r4';

export const metadata = { title: tituloAbaR4('Painel') };

export const dynamic = 'force-dynamic';

export default async function PaginaAdmin() {
    const sessao = await lerSessaoAdmin();
    return <PainelAdmin sessaoInicial={sessao} pagina="inicio" />;
}
