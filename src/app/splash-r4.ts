export const splashBootstrap = String.raw`
(() => {
  const raiz = document.documentElement;
  let tema = 'escuro';
  try {
    const chave = /^\/admin(?:\/|$)/.test(location.pathname) ? 'r4_admin_tema' : 'r4_cliente_tema';
    if (localStorage.getItem(chave) === 'claro') tema = 'claro';
  } catch {}
  raiz.dataset.r4SplashTema = tema;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = tema === 'claro' ? '#FFFFFF' : '#0B0F19';

  try {
    if (sessionStorage.getItem('r4_splash_seen') === '1') {
      raiz.dataset.r4SplashVisto = '1';
      return;
    }
  } catch {}

  function finalizar(evento) {
    if (evento.animationName !== 'r4-splash-saida' || !evento.target.hasAttribute('data-r4-splash')) return;
    raiz.dataset.r4SplashVisto = '1';
    try { sessionStorage.setItem('r4_splash_seen', '1'); } catch {}
    document.removeEventListener('animationend', finalizar);
  }
  document.addEventListener('animationend', finalizar);
})();
`;

export const splashCss = `
[data-r4-splash] { display: none; }
@media (width < 48rem) {
  html[data-r4-splash-tema='escuro'] { background: #0B0F19; }
  html[data-r4-splash-tema='claro'] { background: #FFFFFF; }
  html:not([data-r4-splash-visto]) [data-r4-splash] {
    position: fixed; inset: 0; z-index: 9999;
    display: grid; place-items: center; height: 100dvh;
    overflow: hidden; isolation: isolate; background: #0B0F19;
    pointer-events: none;
    animation: r4-splash-saida 500ms linear 750ms both;
  }
  html[data-r4-splash-tema='claro']:not([data-r4-splash-visto]) [data-r4-splash] { background: #FFFFFF; }
  [data-r4-splash-pattern] {
    position: absolute; inset: 0; z-index: -1; opacity: .05;
    background-image: var(--r4-pattern-dark);
  }
  html[data-r4-splash-tema='claro'] [data-r4-splash-pattern] { background-image: var(--r4-pattern-light); }
  [data-r4-splash-logo] {
    display: block; height: 6rem; width: auto; object-fit: contain;
    animation: r4-splash-zoom 500ms cubic-bezier(.7,0,.84,0) 750ms both;
  }
  html:not([data-r4-splash-visto]) [data-r4-splash-conteudo] {
    animation: r4-splash-assentar 500ms ease-out 750ms;
  }
}
@keyframes r4-splash-zoom {
  0% { transform: scale(1); opacity: 1; animation-timing-function: ease-out; }
  20% { transform: scale(.85); opacity: 1; }
  100% { transform: scale(24); opacity: 0; }
}
@keyframes r4-splash-saida {
  0%, 20% { opacity: 1; visibility: visible; }
  100% { opacity: 0; visibility: hidden; }
}
@keyframes r4-splash-assentar {
  0% { transform: scale(.98); }
  100% { transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  html:not([data-r4-splash-visto]) [data-r4-splash] { animation-duration: 1ms; animation-delay: 150ms; }
  [data-r4-splash-logo], html:not([data-r4-splash-visto]) [data-r4-splash-conteudo] { animation: none; }
}
`;
