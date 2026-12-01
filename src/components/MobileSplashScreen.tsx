'use client';

import Image from 'next/image';
import { padraoEscolarR4 } from './padrao-escolar-r4';
import { useEffect, useState } from 'react';

const chaveSessao = 'r4_mobile_splash_exibida';
const tempoVisivel = 1_250;
const tempoSaida = 500;

export default function MobileSplashScreen() {
    const [tema, setTema] = useState<'claro' | 'escuro' | null>(null);
    const [saindo, setSaindo] = useState(false);
    const [entrou, setEntrou] = useState(false);

    useEffect(() => {
        if (!window.matchMedia('(width < 768px)').matches) return;

        let temaInicial: 'claro' | 'escuro' = 'escuro';
        try {
            if (window.sessionStorage.getItem(chaveSessao)) return;
        } catch {
            // A splash continua disponível quando o navegador bloqueia o armazenamento.
        }

        const areaEquipe = /^\/admin(?:\/|$)/.test(window.location.pathname);
        try {
            const preferencia = window.localStorage.getItem(areaEquipe ? 'r4_admin_tema' : 'r4_cliente_tema');
            if (preferencia === 'claro') temaInicial = 'claro';
        } catch {
            // Usa o mesmo tema inicial dos portais.
        }

        let encerrar: number | undefined;
        let desmontar: number | undefined;
        let entrada: number | undefined;
        const quadro = window.requestAnimationFrame(() => {
            try {
                window.sessionStorage.setItem(chaveSessao, '1');
            } catch {
                // Quando indisponível, o layout ainda mantém uma abertura por montagem.
            }

            setTema(temaInicial);
            entrada = window.requestAnimationFrame(() => {
                entrada = window.requestAnimationFrame(() => setEntrou(true));
            });
            encerrar = window.setTimeout(() => {
                delete document.documentElement.dataset.r4SplashInicial;
                if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                    setTema(null);
                    return;
                }
                setSaindo(true);
                desmontar = window.setTimeout(() => setTema(null), tempoSaida);
            }, tempoVisivel);
        });

        return () => {
            window.cancelAnimationFrame(quadro);
            window.cancelAnimationFrame(entrada ?? 0);
            window.clearTimeout(encerrar);
            window.clearTimeout(desmontar);
        };
    }, []);

    if (!tema) return null;

    const escuro = tema === 'escuro';

    return (
        <div aria-hidden="true" data-r4-mobile-splash={tema}
            className={`fixed inset-x-0 top-0 z-[1000] isolate grid h-dvh place-items-center overflow-hidden transition-opacity duration-500 ease-out motion-reduce:transition-none md:hidden
                ${escuro ? 'bg-[#0B0F19] text-[#F1F5F9]' : 'bg-white text-[#10233B]'}
                ${saindo ? 'pointer-events-none opacity-0' : 'opacity-100'}`}>
            <div className={`absolute inset-0 -z-10 bg-repeat motion-safe:transition-opacity motion-safe:duration-200 motion-safe:ease-out ${escuro ? 'opacity-[0.05]' : 'opacity-[0.06]'} ${entrou ? '' : 'motion-safe:opacity-0'}`}
                style={{ backgroundImage: padraoEscolarR4[tema] }} />
            <div className={`motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out ${saindo ? 'motion-safe:scale-105' : ''}`}>
                <div className={`flex flex-col items-center gap-4 motion-safe:transition-[opacity,scale,translate] motion-safe:duration-200 motion-safe:ease-out ${entrou ? '' : 'motion-safe:translate-y-1 motion-safe:scale-95 motion-safe:opacity-0'}`}>
                    <Image
                        src="/logo-r4.png"
                        alt=""
                        width={88}
                        height={100}
                        className="h-24 w-auto object-contain"
                        loading="eager"
                        unoptimized
                    />
                    <span className="text-lg font-extrabold tracking-[0.18em]">PORTAL R4</span>
                </div>
            </div>
        </div>
    );
}
