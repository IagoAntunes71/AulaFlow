import { Star } from 'lucide-react';

const GITHUB_URL = 'https://github.com/IagoAntunes71/agenda-funcional-r4';
const DISCORD_URL = 'https://discord.gg/uWSbeWV6N';

const pill = 'group inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-full border px-3 py-1.5 text-center text-sm font-bold text-white transition-all duration-200 ease-out active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 motion-reduce:transition-none';

export function GitHubStarButton({ href = GITHUB_URL }: { href?: string }) {
    return (
        <a href={href} target="_blank" rel="noopener noreferrer"
            className={pill + ' border-slate-700/80 bg-[#151E32] hover:border-amber-400 active:border-amber-400 hover:shadow-[0_0_16px_rgba(251,191,36,0.35)] active:shadow-[0_0_16px_rgba(251,191,36,0.35)] focus-visible:outline-amber-400'}>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-5 shrink-0">
                <path d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54v-2.1c-3.13.68-3.79-1.33-3.79-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.72 1.16 1.72 1.16 1 1.71 2.63 1.22 3.27.93.1-.72.39-1.22.71-1.5-2.5-.29-5.13-1.25-5.13-5.56 0-1.23.44-2.24 1.16-3.03-.12-.28-.5-1.43.11-2.98 0 0 .95-.3 3.1 1.16a10.78 10.78 0 0 1 5.63 0c2.15-1.46 3.09-1.16 3.09-1.16.62 1.55.23 2.7.12 2.98.72.79 1.15 1.8 1.15 3.03 0 4.32-2.63 5.27-5.14 5.55.4.35.76 1.03.76 2.08v3.11c0 .3.2.65.78.54A11.25 11.25 0 0 0 12 .75Z" />
            </svg>
            <span>Dar estrela no GitHub</span>
            <Star aria-hidden="true" className="size-4 shrink-0 fill-current text-amber-400 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-110 motion-safe:group-active:scale-110" />
        </a>
    );
}

export function DiscordTopicsButton({ href = DISCORD_URL }: { href?: string }) {
    return (
        <a href={href} target="_blank" rel="noopener noreferrer"
            className={pill + ' border-indigo-300/40 bg-[#5865F2] hover:border-white active:border-white hover:shadow-[0_0_16px_rgba(88,101,242,0.55)] active:shadow-[0_0_16px_rgba(88,101,242,0.55)] focus-visible:outline-sky-500'}>
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white text-[#5865F2]">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-[18px]">
                    <path d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52c-.21.38-.45.89-.62 1.3a18.3 18.3 0 0 0-5.42 0c-.17-.41-.42-.92-.63-1.3a19.7 19.7 0 0 0-4.89 1.53C.78 8.95-.06 13.4.36 17.79a19.9 19.9 0 0 0 6 3.02c.48-.65.91-1.33 1.28-2.06-.7-.26-1.36-.58-1.99-.95.17-.12.33-.25.49-.38 3.84 1.78 8 1.78 11.79 0l.5.38c-.64.38-1.3.7-2 .96.37.72.8 1.41 1.28 2.05a19.8 19.8 0 0 0 6-3.02c.49-5.09-.84-9.5-3.39-13.42ZM8.06 15.08c-1.17 0-2.13-1.08-2.13-2.4 0-1.32.94-2.4 2.13-2.4 1.18 0 2.15 1.09 2.13 2.4 0 1.32-.95 2.4-2.13 2.4Zm7.88 0c-1.17 0-2.13-1.08-2.13-2.4 0-1.32.94-2.4 2.13-2.4s2.15 1.09 2.13 2.4c0 1.32-.94 2.4-2.13 2.4Z" />
                </svg>
            </span>
            <span>Procure os Assuntos</span>
        </a>
    );
}
