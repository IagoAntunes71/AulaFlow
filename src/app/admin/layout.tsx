import type { ReactNode } from 'react';
import { metadadosPwaR4 } from '@/lib/pwa-r4';

export const metadata = metadadosPwaR4('equipe');

export default function AdminLayout({ children }: { children: ReactNode }) {
    return <>{children}</>;
}
