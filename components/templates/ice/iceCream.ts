// Lógica pura de la heladería: un producto "Helado" de venta por peso cuyas variaciones
// (¼, ½, 1 kg) traen min_flavors / max_flavors, y sus sabores son extras de $0 vinculados.
export const isIceCreamProduct = (p: any) =>
  !!p && p.sale_type === 'peso' && Array.isArray(p.variations) &&
  p.variations.some((v: any) => Number(v?.max_flavors) > 0);

export const hasIceCream = (products: any[] | undefined) => (products || []).some(isIceCreamProduct);

export const flavorsOf = (product: any, extras: any[] | undefined) =>
  (extras || []).filter((ex: any) => ex.product_extras?.some((r: any) => String(r.product_id) === String(product.id)));

export const sizeLimits = (variation: any) => {
  const max = Math.max(1, Number(variation?.max_flavors) || 1);
  const min = Math.min(max, Math.max(1, Number(variation?.min_flavors) || 1));
  return { min, max };
};

export const sumCounts = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0);

// Al cambiar a un tamaño más chico se recorta desde el último sabor elegido.
export function trimCounts(counts: Record<string, number>, max: number) {
  const out = { ...counts };
  let total = sumCounts(out);
  for (const k of Object.keys(out).reverse()) {
    while (out[k] > 0 && total > max) { out[k]--; total--; }
  }
  return out;
}

export const money = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0 }).format(n);
