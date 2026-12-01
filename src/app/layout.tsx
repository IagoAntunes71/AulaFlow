import { metadadosPwaR4 } from '@/lib/pwa-r4';
import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { ProvedorCoresR4 } from '@/components/CoresInterfaceR4';
import { ProvedorTextosR4 } from '@/components/TextosInterfaceR4';
import MobileSplashScreen from '@/components/MobileSplashScreen';

const inter = Inter({ subsets: ['latin'], variable: '--r4-fonte-painel' });

export const metadata: Metadata = {
  ...metadadosPwaR4('portal'),
  description: 'Agendamento online de aulas de reforço da R4 Ensina.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#020617',
};

export default function RootLayout({
                                     children,
                                   }: Readonly<{
  children: React.ReactNode;
}>) {
  return (
      <html lang="pt-BR" suppressHydrationWarning>
      <head>
          <style>{`@media (width < 768px) {
    html[data-r4-splash-inicial]::before { content: ""; position: fixed; inset: 0; z-index: 999; background: #0B0F19; }
    html[data-r4-splash-inicial="claro"]::before { background: #fff; }
  }`}</style>
          <script dangerouslySetInnerHTML={{ __html: `(() => {
    if (!matchMedia('(width < 768px)').matches) return;
    try { if (sessionStorage.getItem('r4_mobile_splash_exibida')) return; } catch {}
    let tema = 'escuro';
    try { tema = localStorage.getItem(/^\\/admin(?:\\/|$)/.test(location.pathname) ? 'r4_admin_tema' : 'r4_cliente_tema') || tema; } catch {}
    document.documentElement.dataset.r4SplashInicial = tema;
    setTimeout(() => delete document.documentElement.dataset.r4SplashInicial, 4000);
  })();` }} />
      </head>
      <body className={`${inter.className} ${inter.variable} bg-slate-950 text-slate-100 antialiased`}>
      <MobileSplashScreen />
      <ProvedorCoresR4><ProvedorTextosR4>{children}</ProvedorTextosR4></ProvedorCoresR4>
      </body>
      </html>
  );
}