// Configure apenas no servidor. Use a chave cadastrada no PSP da R4.
export const PIX_KEY = process.env.R4_PIX_CHAVE?.trim() || '';
export const PIX_MERCHANT_NAME = process.env.R4_PIX_NOME?.trim() || '';
export const PIX_MERCHANT_CITY = process.env.R4_PIX_CIDADE?.trim() || '';

function campo(id: string, valor: string) {
    if (!/^[\x20-\x7E]+$/.test(valor) || valor.length > 99) throw new Error('Campo Pix inválido.');
    return id + String(valor.length).padStart(2, '0') + valor;
}

function textoPix(valor: string, limite: number) {
    const texto = valor.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/[^A-Z0-9 .-]/g, '').trim();
    if (!texto || texto.length > limite) throw new Error('Dados do recebedor Pix inválidos.');
    return texto;
}

export function crc16Pix(payload: string) {
    let crc = 0xffff;
    for (const byte of new TextEncoder().encode(payload)) {
        crc ^= byte << 8;
        for (let bit = 0; bit < 8; bit++) crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function gerarPixPayload(valorCentavos: number, txid: string, recebedor = {
    chave: PIX_KEY, nome: PIX_MERCHANT_NAME, cidade: PIX_MERCHANT_CITY,
}) {
    if (!Number.isSafeInteger(valorCentavos) || valorCentavos <= 0 || valorCentavos > 999999999999 ||
        !/^[a-zA-Z0-9]{1,25}$/.test(txid) || !/^[!-~]{1,77}$/.test(recebedor.chave)) {
        throw new Error('Dados da cobrança Pix inválidos.');
    }
    const payload = campo('00', '01') +
        campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', recebedor.chave)) +
        campo('52', '0000') + campo('53', '986') + campo('54', (valorCentavos / 100).toFixed(2)) +
        campo('58', 'BR') + campo('59', textoPix(recebedor.nome, 25)) +
        campo('60', textoPix(recebedor.cidade, 15)) + campo('62', campo('05', txid)) + '6304';
    return payload + crc16Pix(payload);
}
