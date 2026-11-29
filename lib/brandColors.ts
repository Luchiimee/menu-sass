/**
 * Colores de marca → colores del menú.
 *
 * El dueño elige 2 colores de su marca (principal y, opcional, secundario) y si quiere el fondo
 * claro u oscuro. De ahí se arman todas las columnas de color que leen las plantillas.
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
// Plantillas donde el nombre y la descripción del local van sobre la foto de portada (no se tocan).
const HEADER_ON_IMAGE = ['classic'];

export const BRAND_PALETTES: { name: string; primary: string; secondary: string; mode: BrandMode }[] = [
  { name: 'Snappy', primary: '#1BB179', secondary: '#F2C94C', mode: 'light' },
  { name: 'Parrilla', primary: '#C2410C', secondary: '#7C2D12', mode: 'light' },
  { name: 'Noche', primary: '#F2C94C', secondary: '#3A3B30', mode: 'dark' },
  { name: 'Mar', primary: '#378ADD', secondary: '#1D4F82', mode: 'light' },
  { name: 'Pizzería', primary: '#D62828', secondary: '#1F7A3A', mode: 'light' },
  { name: 'Café', primary: '#8B5E3C', secondary: '#E8D5BE', mode: 'light' },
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
export function brandColumns(templateId: string, primaryIn: string, secondaryIn: string | null | undefined, modeIn: BrandMode): Record<string, string> {
  const P = toHex(parseHex(primaryIn) || [27, 177, 121]);
  const mode: BrandMode = DARK_ONLY_TEMPLATES.includes(templateId) ? 'dark' : LIGHT_ONLY_TEMPLATES.includes(templateId) ? 'light' : modeIn;
  const dark = mode === 'dark';

  // Neutros con un toque del principal
  const bg = dark ? mix('#121212', P, 0.06) : mix('#FFFFFF', P, 0.04);
  const card = dark ? mix('#1E1E1E', P, 0.08) : WHITE;
  const surface = dark ? mix('#262626', P, 0.12) : mix('#FFFFFF', P, 0.09);
  const ink = readableOn(dark ? mix('#F5F5F5', P, 0.06) : mix('#111111', P, 0.15), card, 7);
  const muted = readableOn(dark ? mix('#A3A3A3', P, 0.1) : mix('#6B6B6B', P, 0.12), card, 4.5);

  // Secundario: el elegido, o un tono suave del principal
  const parsedS = parseHex(secondaryIn || '');
  const S = parsedS ? toHex(parsedS) : dark ? mix(card, P, 0.25) : mix(WHITE, P, 0.14);

  const accentText = readableOn(P, card, 3);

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
    cat_bg_color: surface,
    cat_title_color: readableOn(ink, bg, 4.5),
    cat_text_color: readableOn(muted, surface, 4.5),
    cat_active_bg_color: P,
    cat_active_text_color: onColor(P),
    search_bg_color: surface,
    search_icon_color: readableOn(muted, surface, 3),
    promo_bg_color: S,
    promo_text_color: contrast(readableOn(P, S, 4.5), S) >= 4.5 && contrast(P, S) >= 3 ? readableOn(P, S, 4.5) : onColor(S),
    hero_badge_bg: parsedS ? S : P,
    hero_badge_color: onColor(parsedS ? S : P),
  };
  // Alterna Pro pinta el precio como pastilla con texto blanco fijo
  if (templateId === 'alterna-pro') out.card_price_color = readableOn(P, WHITE, 3);
  if (!HEADER_ON_IMAGE.includes(templateId)) {
    out.text_color = readableOn(ink, bg, 7);
    out.description_color = readableOn(muted, bg, 4.5);
  }
  return out;
}

// ---------- colores desde el logo ----------
/**
 * Recibe los píxeles RGBA de un logo (ya achicado, ~64x64) y devuelve hasta 2 colores de marca:
 * descarta transparentes, casi blancos, casi negros y grises; agrupa por tono y se queda con los
 * grupos más grandes (ponderados por saturación).
 */
export function colorsFromPixels(data: Uint8ClampedArray | number[]): string[] {
  const buckets: { w: number; r: number; g: number; b: number }[] = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
  for (let i = 0; i + 3 < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
    if (a < 128) continue;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2 / 255;
    if (l > 0.92 || l < 0.08) continue;
    const s = max === min ? 0 : (max - min) / 255 / (1 - Math.abs(2 * l - 1));
    if (s < 0.25) continue;
    let h = 0;
    const d = max - min;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    const k = Math.floor(h / 30) % 12;
    const w = s;
    buckets[k].w += w; buckets[k].r += r * w; buckets[k].g += g * w; buckets[k].b += b * w;
  }
  const ranked = buckets
    .map((bk, i) => ({ ...bk, i }))
    .filter((bk) => bk.w > 0)
    .sort((a, b) => b.w - a.w);
  const total = ranked.reduce((s, b) => s + b.w, 0);
  const picked: string[] = [];
  const used: number[] = [];
  for (const bk of ranked) {
    if (bk.w < total * 0.08) break;
    // no repetir tonos vecinos (ej. dos rojos)
    if (used.some((u) => Math.min(Math.abs(u - bk.i), 12 - Math.abs(u - bk.i)) <= 1)) continue;
    used.push(bk.i);
    picked.push(toHex([bk.r / bk.w, bk.g / bk.w, bk.b / bk.w]));
    if (picked.length === 2) break;
  }
  return picked;
}

/** Lee el logo (URL pública) y devuelve sus colores de marca. Vacío si no se pudo. */
export async function colorsFromLogo(url: string): Promise<string[]> {
  if (typeof window === 'undefined' || !url) return [];
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url + (url.includes('?') ? '&' : '?') + 'cc=1';
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(); });
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    if (!ctx) return [];
    ctx.drawImage(img, 0, 0, 64, 64);
    return colorsFromPixels(ctx.getImageData(0, 0, 64, 64).data);
  } catch {
    return [];
  }
}
