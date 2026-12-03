import { metadadosPwaR4 } from '@/lib/pwa-r4';
import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { splashBootstrap, splashCss } from './splash-r4';
import { ProvedorCoresR4 } from '@/components/CoresInterfaceR4';
import { ProvedorTextosR4 } from '@/components/TextosInterfaceR4';
import MobileSplashScreen from '@/components/MobileSplashScreen';
import AtualizacaoAppR4 from '@/components/AtualizacaoAppR4';

const inter = Inter({ subsets: ['latin'], variable: '--r4-fonte-painel' });

export const metadata: Metadata = {
  ...metadadosPwaR4('portal'),
  description: 'Agendamento online de aulas de reforço da R4 Ensina.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
                                     children,
                                   }: Readonly<{
  children: React.ReactNode;
}>) {
  return (
      <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#0B0F19" suppressHydrationWarning />
        <link rel="preload" as="image" href="/logo-r4.png" media="(width < 48rem)" />
        <style dangerouslySetInnerHTML={{ __html: splashCss }} />
        {/* O tema e o estado da sessão precisam estar prontos antes da primeira pintura. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script dangerouslySetInnerHTML={{ __html: splashBootstrap }} />
      </head>
      <body className={`${inter.className} ${inter.variable} bg-slate-950 text-slate-100 antialiased`}>
      <MobileSplashScreen />
      <div data-r4-splash-conteudo>
        <ProvedorCoresR4><ProvedorTextosR4>{children}</ProvedorTextosR4></ProvedorCoresR4><AtualizacaoAppR4
          versao={process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA}
      />
      </div>
      </body>
      </html>
  );
}