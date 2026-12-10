/**
 * Colores de marca → colores del menú.
 *
 * El dueño elige los colores de su marca y si quiere el fondo claro u oscuro:
 *  - principal (obligatorio): botones, comprar, precios, categoría activa
 *  - secundario (opcional): etiquetas, categorías y detalles
 *  - acento (opcional): promos, descuentos y destacado del día De ahí se arman todas las columnas de color que leen las plantillas.
 * Los neutros (fondo, tarjetas, textos) no se piden: se generan con un toque del color principal
 * y se ajustan para que siempre se lean (contraste WCAG).
 *
 * IMPORTANTE: la app Android tiene una copia exacta de esta lógica (data/BrandColors.kt).
 * Si cambiás un número acá, cambialo allá también. Los casos de prueba están en
 * scripts/brandColors.test.mjs y el mismo set se usa para comparar con Android.
 */

export type BrandMode = 'light' | 'dark';

// Plantillas cuya identidad es oscura: solo se ofrecen con fondo oscuro.
export const DARK_ONLY_TEMPLATES = ['urban', 'visualgrid', 'icecream-grid', 'bistro'];
// Plantillas cuya identidad es clara (encabezado blanco fijo): solo se ofrecen con fondo claro.
export const LIGHT_ONLY_TEMPLATES = ['icecream-v1'];
// Plantillas donde el nombre y la descripción del local van sobre el encabezado de color principal (o la portada).
const HEADER_ON_IMAGE = ['classic'];

// Paletas de ejemplo. Regla para que combinen: el secundario es el MISMO tono que el principal (más oscuro o más
// claro) y el acento es un análogo (vecino en el círculo cromático) o un complementario suave. Nunca tres colores
// fuertes que compiten (por eso la Noche vieja, amarillo + oliva + naranja, se veía "rota").
export const BRAND_PALETTES: { name: string; primary: string; secondary: string; accent: string; mode: BrandMode }[] = [
  { name: 'Snappy', primary: '#1BB179', secondary: '#0F5C40', accent: '#F2C94C', mode: 'light' },
  { name: 'Pizzería', primary: '#C62828', secondary: '#2E7D32', accent: '#F6E7C8', mode: 'light' },
  { name: 'Brasa', primary: '#C8452C', secondary: '#E9D8C4', accent: '#E6A23C', mode: 'dark' },
  { name: 'Parrilla', primary: '#9E2B25', secondary: '#5C4033', accent: '#D9A441', mode: 'light' },
  { name: 'Noche', primary: '#B08D3F', secondary: '#E8E2D5', accent: '#8C6D2C', mode: 'dark' },
  { name: 'Costa', primary: '#1F4E5F', secondary: '#5AA9A3', accent: '#E2683C', mode: 'light' },
  { name: 'Café', primary: '#6F4E37', secondary: '#A9744F', accent: '#7D8A5B', mode: 'light' },
  { name: 'Verde', primary: '#4F7942', secondary: '#88B04B', accent: '#E9A85C', mode: 'light' },
  { name: 'Sushi', primary: '#D7263D', secondary: '#F5F0E6', accent: '#C9A45C', mode: 'dark' },
  { name: 'Diner', primary: '#E63946', secondary: '#1D3557', accent: '#FFB703', mode: 'light' },
  { name: 'Heladería', primary: '#E56B9F', secondary: '#7FC8C0', accent: '#FFD6A5', mode: 'light' },
  { name: 'Cervecería', primary: '#D98E04', secondary: '#F2E8CF', accent: '#8C3B1E', mode: 'dark' },
];

// ---------- color helpers ----------
type RGB = [number, number, number];

export function parseHex(hex?: string | null): RGB | null {
  if (!hex) return null;
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function toHex([r, g, b]: RGB): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return ('#' + c(r) + c(g) + c(b)).toUpperCase();
}

export function mix(a: string, b: string, t: number): string {
  const x = parseHex(a), y = parseHex(b);
  if (!x || !y) return a;
  return toHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

export function luminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 1;
  const ch = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export function contrast(a: string, b: string): number {
  const l1 = luminance(a), l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const INK = '#15160E';
const WHITE = '#FFFFFF';

/**
 * Texto para poner arriba de `bg` (botones, pastillas, franjas): blanco si alcanza 3:1
 * (texto en negrita, como lo usan las plantillas), si no el que más contraste.
 */
export function onColor(bg: string): string {
  if (contrast(WHITE, bg) >= 3) return WHITE;
  return contrast(WHITE, bg) >= contrast(INK, bg) ? WHITE : INK;
}

/**
 * Versión de `color` que se lee sobre `bg` (mín. `min`:1). Oscurece o aclara de a 8%
 * manteniendo el tono, así un amarillo de marca sigue siendo "su" amarillo pero legible.
 */
export function readableOn(color: string, bg: string, min: number): string {
  if (contrast(color, bg) >= min) return color;
  const target = luminance(bg) > 0.5 ? '#000000' : '#FFFFFF';
  for (let i = 1; i <= 12; i++) {
    const c = mix(color, target, i * 0.08);
    if (contrast(c, bg) >= min) return c;
  }
  return onColor(bg);
}

// ---------- marca → columnas ----------
export function brandColumns(templateId: string, primaryIn: string, secondaryIn: string | null | undefined, accentIn: string | null | undefined, modeIn: BrandMode): Record<string, string> {
  const P = toHex(parseHex(primaryIn) || [27, 177, 121]);
  const mode: BrandMode = DARK_ONLY_TEMPLATES.includes(templateId) ? 'dark' : LIGHT_ONLY_TEMPLATES.includes(templateId) ? 'light' : modeIn;
  const dark = mode === 'dark';

  // Neutros con un toque del principal
  // Fondo, tarjetas y buscador salen del MISMO color (el fondo) subiendo de a poco la luz, así son de la misma
  // familia y no tres grises distintos que no combinan.
  const bg = dark ? mix('#121212', P, 0.05) : mix('#FFFFFF', P, 0.035);
  const card = dark ? mix(bg, '#FFFFFF', 0.05) : WHITE;
  const surface = dark ? mix(bg, '#FFFFFF', 0.09) : mix('#FFFFFF', P, 0.07);
  const ink = readableOn(dark ? mix('#F5F5F5', P, 0.06) : mix('#111111', P, 0.15), card, 7);
  const muted = readableOn(dark ? mix('#A3A3A3', P, 0.1) : mix('#6B6B6B', P, 0.12), card, 4.5);

  // Secundario (etiquetas, categorías, detalles): si no hay, las categorías quedan neutras
  const parsedS = parseHex(secondaryIn || '');
  const S = parsedS ? toHex(parsedS) : null;
  const catBg = S ? mix(surface, S, dark ? 0.16 : 0.12) : surface;
  const catText = S ? readableOn(S, catBg, 4.5) : readableOn(muted, catBg, 4.5);

  // Acento (promos, descuentos, destacado): si no hay, un tono suave del principal
  const parsedA = parseHex(accentIn || '');
  const A = parsedA ? toHex(parsedA) : dark ? mix(card, P, 0.25) : mix(WHITE, P, 0.14);
  const badge = parsedA ? A : P;

  const accentText = readableOn(P, card, 3);
  const promoBg = dark ? mix(bg, A, 0.18) : mix(WHITE, A, 0.2);

  const out: Record<string, string> = {
    bg_color: bg,
    theme_color: P,
    card_color: card,
    card_name_color: ink,
    card_name_bg: card,
    card_desc_color: muted,
    card_price_color: accentText,
    card_btn_bg: P,
    card_btn_text: onColor(P),
    cat_bg_color: catBg,
    cat_title_color: S ? readableOn(S, bg, 4.5) : readableOn(ink, bg, 4.5),
    cat_text_color: catText,
    cat_active_bg_color: P,
    cat_active_text_color: onColor(P),
    search_bg_color: surface,
    search_icon_color: S ? readableOn(S, surface, 3) : readableOn(muted, surface, 3),
    // La franja de promo es un bloque ancho: con el acento puro compite con el encabezado (regla 60-30-10).
    // Va como un tinte suave del acento y el texto en el acento, que queda como el 10 % que resalta.
    promo_bg_color: promoBg,
    promo_text_color: readableOn(A, promoBg, 4.5),
    hero_badge_bg: badge,
    hero_badge_color: onColor(badge),
  };
  // Alterna Pro pinta el precio como pastilla con texto blanco fijo
  if (templateId === 'alterna-pro') out.card_price_color = readableOn(P, WHITE, 3);
  if (HEADER_ON_IMAGE.includes(templateId)) {
    // Classic: el nombre va sobre el encabezado pintado con el principal (o sobre la portada)
    const head = onColor(P);
    out.text_color = head;
    out.description_color = readableOn(mix(head, P, 0.3), P, 3);
  } else {
    out.text_color = readableOn(ink, bg, 7);
    out.description_color = readableOn(muted, bg, 4.5);
  }
  return out;
}
