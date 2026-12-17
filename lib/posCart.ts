// Punto de venta de mostrador (Caja → Venta): el ticket que se va armando y cómo se guarda.
// Los renglones usan el mismo formato que un pedido del menú (id, name, price, quantity, uniqueId, extrasList),
// así el trigger freeze_order_item_costs congela el costo de cada producto y la venta aparece en Rentabilidad.
// Producto con variaciones: id = `${productId}-${índice}` y nombre "Producto (variación)", igual que el menú.
// Adicionales: extras[].quantity es por unidad de producto (igual que el carrito del menú, lib/cartLines.ts).

export type PosExtra = { id: string; name: string; price: number; quantity: number };
export type PosLine = { key: string; id: string; name: string; price: number; quantity: number; extras: PosExtra[] };

const extrasKey = (extras: PosExtra[]) =>
  extras.filter((e) => e.quantity > 0).map((e) => `${e.id}:${e.quantity}`).sort().join(',');

// Precio de UNA unidad con sus adicionales
export const unitPrice = (l: Pick<PosLine, 'price' | 'extras'>) =>
  l.price + (l.extras ?? []).reduce((s, e) => s + e.price * e.quantity, 0);

export const roundMoney = (n: number) => Math.round(n * 100) / 100;

export function addLine(lines: PosLine[], id: string, name: string, price: number, extras: PosExtra[] = [], quantity = 1): PosLine[] {
  const clean = extras.filter((e) => e.quantity > 0).map((e) => ({ ...e }));
  const k = extrasKey(clean);
  const i = lines.findIndex((l) => l.id === id && l.price === price && l.name === name && extrasKey(l.extras ?? []) === k);
  if (i >= 0) return lines.map((l, j) => (j === i ? { ...l, quantity: l.quantity + quantity } : l));
  return [...lines, { key: `${id}:${Date.now()}:${lines.length}`, id, name, price, quantity, extras: clean }];
}

export function changeQty(lines: PosLine[], key: string, delta: number): PosLine[] {
  return lines.flatMap((l) => (l.key !== key ? [l] : l.quantity + delta <= 0 ? [] : [{ ...l, quantity: l.quantity + delta }]));
}

export const ticketTotal = (lines: PosLine[]) => roundMoney(lines.reduce((s, l) => s + unitPrice(l) * l.quantity, 0));

// Vuelto cuando paga en efectivo. null = todavía no puso con cuánto paga; negativo = le falta.
export function changeDue(total: number, paidWith: number | null): number | null {
  if (paidWith == null || !Number.isFinite(paidWith)) return null;
  return roundMoney(paidWith - total);
}

// Billetes redondos para "paga con": el total y los próximos montos redondos por encima
export function quickPayAmounts(total: number): number[] {
  if (total <= 0) return [];
  const out = new Set<number>([total]);
  for (const step of [1000, 2000, 5000, 10000, 20000]) out.add(Math.ceil(total / step) * step);
  return [...out].filter((n) => n >= total).sort((a, b) => a - b).slice(0, 4);
}

// Renglones para orders.items (mismo formato que el carrito del menú)
export function toOrderItems(lines: PosLine[]) {
  return lines.map((l, i) => ({
    id: l.id, name: l.name, price: l.price, quantity: l.quantity,
    uniqueId: `${l.id}-pos${i + 1}`,
    extrasList: (l.extras ?? []).map((e) => ({ id: e.id, name: e.name, price: e.price, quantity: e.quantity })),
  }));
}
