'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';

const chaveSessao = 'r4_mobile_splash_exibida';
const tempoVisivel = 1_250;
const tempoSaida = 500;

function criarPadraoEscolar(cor: string) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="252" height="272" viewBox="0 0 252 272" fill="none" stroke="${cor}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
      <g transform="translate(19 24) rotate(-17 14 14)">
        <path d="M14 7C10 4 6 4 2 5v17c4-1 8-1 12 2 4-3 8-3 12-2V5c-4-1-8-1-12 2v17M6 10l4 1m-4 4 4 1m8-5 4-1m-4 6 4-1"/>
      </g>
      <g transform="translate(101 17) rotate(18 14 14)">
        <path d="M5 18 19 4a3 3 0 0 1 4 0l1 1a3 3 0 0 1 0 4L10 23l-7 2 2-7ZM16 7l5 5M5 18l5 5"/>
      </g>
      <g transform="translate(198 34) rotate(-21 14 14)">
        <rect x="1" y="8" width="26" height="12" rx="2"/><path d="M6 8v6m5-6v4m5-4v6m5-6v4"/>
      </g>
      <g transform="translate(53 102) rotate(13 14 14)">
        <rect x="5" y="1" width="18" height="26" rx="3"/><path d="M9 5h10v5H9zM9 15h2m6 0h2m-10 4h2m6 0h2m-10 4h2m6 0h2"/>
      </g>
      <g transform="translate(148 88) rotate(-16 14 14)">
        <path d="M10 21v-2c0-2-4-4-4-9a8 8 0 1 1 16 0c0 5-4 7-4 9v2zm1 4h6M14 21v-6m-3-2 3 2 3-2"/>
      </g>
      <g transform="translate(207 143) rotate(16 14 14)">
        <path d="m1 10 13-6 13 6-13 6Zm5 3v7c4 5 12 5 16 0v-7m5-3v10"/>
      </g>
      <g transform="translate(17 179) rotate(-14 14 14)">
        <rect x="4" y="7" width="20" height="19" rx="5"/><path d="M10 7V5a4 4 0 0 1 8 0v2M8 19a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v3H8z"/>
      </g>
      <g transform="translate(104 160) rotate(18 14 14)">
        <path d="M2 9h10M7 4v10m10 3 8 8m0-8-8 8"/>
      </g>
      <g transform="translate(75 228) rotate(-19 14 14)">
        <path d="M1 10h10M1 15h10m8-3h8m-4-5h.01m-.01 10h.01"/>
      </g>
      <g transform="translate(158 213) rotate(22 14 14)">
        <path d="M14 7C10 4 6 4 2 5v17c4-1 8-1 12 2 4-3 8-3 12-2V5c-4-1-8-1-12 2v17M6 10l4 1m8 0 4-1"/>
      </g>
      <path d="M82 71h5m-2.5-2.5v5M178 169h5m-2.5-2.5v5M230 230h5m-2.5-2.5v5M24 247h4m-2-2v4"/>
      <circle cx="143" cy="59" r="1.5"/><circle cx="227" cy="98" r="1.5"/><circle cx="16" cy="140" r="1.5"/><circle cx="110" cy="208" r="1.5"/>
    </svg>`;

    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const padroes = { claro: criarPadraoEscolar('#385D8A'), escuro: criarPadraoEscolar('#38BDF8') };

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
                style={{ backgroundImage: padroes[tema] }} />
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
