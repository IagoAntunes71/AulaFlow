export function descontoPosPago(subtotal: number, quantidade: number) {
    const percentual = quantidade >= 8 ? 15 : quantidade >= 4 ? 10 : 0;
    return { percentual, total: subtotal - Math.round(subtotal * percentual / 100) };
}
