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
    return (
        <div aria-hidden="true" data-r4-splash
            className="fixed inset-0 z-[9999] h-dvh opacity-100 md:hidden">
            <div data-r4-splash-pattern style={{
                '--r4-pattern-dark': padroes.escuro,
                '--r4-pattern-light': padroes.claro,
            } as React.CSSProperties} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img data-r4-splash-logo src="/logo-r4.png" alt="" width={88} height={100}
                loading="eager" fetchPriority="high" className="scale-100 opacity-100" />
        </div>
    );
}
