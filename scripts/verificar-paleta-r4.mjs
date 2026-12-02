import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const tonsLegados = /#(?:251b19|60443d|513932|312320|faf2ec|fffdfa|352522|221918|302321|f8e3da|432b27|392a26|533c36|42312e|f9eee7|422d28|60423a)(?![a-f0-9])/i;
const fontes = readdirSync('src', { recursive: true, withFileTypes: true });

for (const fonte of fontes) {
    if (!fonte.isFile() || !/\.(?:css|tsx?)$/.test(fonte.name)) continue;
    const caminho = join(fonte.parentPath, fonte.name);
    let conteudo = readFileSync(caminho, 'utf8');
    if (caminho.replaceAll('\\', '/') === 'src/lib/cores-r4.ts') {
        conteudo = conteudo.replace(/const PALETA_LEGADA_R4: PaletaR4 = \{[\s\S]*?^\};/m, '');
    }
    for (const [indice, linha] of conteudo.split('\n').entries()) {
        if (tonsLegados.test(linha)) {
            console.error(caminho + ':' + (indice + 1) + ' - tom marrom legado na interface R4.');
            process.exitCode = 1;
        }
    }
}
