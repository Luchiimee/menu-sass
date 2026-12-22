// Datos de los menús que muestra la home (sección "Ejemplos" y mockup de la portada).
// SOLO servidor: lee con service role una lista CERRADA de columnas de comercios elegidos a mano.
// Así lo que se ve en la home sale del menú real al que lleva cada link, no de textos escritos a mano.

import { getSupabaseAdmin } from './supabaseAdmin';

export type ShowcaseKind = 'real' | 'demo';

export type ShowcaseConfig = {
  slug: string;
  kind: ShowcaseKind;
  rubro: string;
  note: string;
  // Solo en demos: firma de la reseña de ejemplo (se muestra marcada como ejemplo). Un cliente real
  // lleva su comentario textual y su firma; nunca se inventa una reseña a nombre de un comercio real.
  author?: string;
};

// Orden en que aparecen en la home. 'real' = cliente que aceptó aparecer; 'demo' = cuenta nuestra de ejemplo.
export const SHOWCASE: ShowcaseConfig[] = [
  {
    slug: 'Donacocafrutosecos',
    kind: 'real',
    rubro: 'Dietética',
    // Pendiente: reemplazar por el comentario textual de la dueña (con su firma en author).
    note: 'Catálogo completo con fotos y venta por peso: sus clientes arman el pedido desde el celular, sin preguntar precios por WhatsApp.',
  },
  {
    slug: 'snappy-demo',
    kind: 'demo',
    rubro: 'Hamburguesería',
    note: 'Los viernes se nos llenaba el WhatsApp y perdíamos pedidos. Ahora entran todos al panel, ordenados, y el cliente ve solo cuándo sale su burger. Cambiamos precios en un minuto, sin reimprimir nada.',
    author: 'Martín, Toro Burger',
  },
  {
    slug: 'fuoco-pizzeria',
    kind: 'demo',
    rubro: 'Pizzería',
    note: 'Pusimos el QR en cada mesa y los mozos ya no corren con la comanda en papel. El delivery cobra el envío según la zona, así que se terminaron las discusiones por el precio.',
    author: 'Lucía, Fuoco Pizzería',
  },
];


export type ShowcaseProduct = { name: string; price: number | null; image: string | null };

export type ShowcaseMenu = ShowcaseConfig & {
  name: string;
  logo: string | null;
  cover: string | null;
  categories: string[];
  products: ShowcaseProduct[];
};

type Variation = { price?: number | string | null };

function displayPrice(price: unknown, variations: unknown): number | null {
  const p = Number(price);
  if (Number.isFinite(p) && p > 0) return p;
  if (Array.isArray(variations)) {
    const prices = (variations as Variation[]).map((v) => Number(v?.price)).filter((n) => Number.isFinite(n) && n > 0);
    if (prices.length) return Math.min(...prices);
  }
  return null;
}

export async function getShowcaseMenus(configs: ShowcaseConfig[] = SHOWCASE): Promise<ShowcaseMenu[]> {
  try {
    const sb = getSupabaseAdmin();
    const { data: restaurants } = await sb
      .from('restaurants')
      .select('id, name, slug, logo_url, banner_url, template_id')
      .in('slug', configs.map((c) => c.slug));
    if (!restaurants?.length) return [];

    const ids = restaurants.map((r) => r.id);
    const [{ data: categories }, { data: products }] = await Promise.all([
      sb.from('categories').select('id, name, restaurant_id, sort_order, menu_kind').in('restaurant_id', ids).order('sort_order', { ascending: true }),
      sb
        .from('products')
        .select('name, price, variations, image_url, category_id, restaurant_id, es_destacado, is_available, menu_kind')
        .in('restaurant_id', ids)
        .neq('is_available', false),
    ]);

    const out: ShowcaseMenu[] = [];
    for (const cfg of configs) {
      const r = restaurants.find((x) => x.slug === cfg.slug);
      if (!r) continue;
      const isIce = ['icecream-v1', 'icecream-grid'].includes(r.template_id ?? '');
      const prods = (products ?? []).filter((p) => p.restaurant_id === r.id && (p.menu_kind === 'helado') === isIce);
      const cats = (categories ?? []).filter(
        (c) => c.restaurant_id === r.id && (c.menu_kind === 'helado') === isIce && prods.some((p) => p.category_id === c.id),
      );
      const ranked = [...prods].sort(
        (a, b) => Number(!!b.es_destacado) - Number(!!a.es_destacado) || Number(!!b.image_url) - Number(!!a.image_url),
      );
      const shown = ranked
        .map((p) => ({ name: String(p.name).trim(), price: displayPrice(p.price, p.variations), image: p.image_url || null }))
        .filter((p) => p.price !== null)
        .slice(0, 4);
      out.push({
        ...cfg,
        name: r.name,
        logo: r.logo_url || null,
        cover: r.banner_url || shown.find((p) => p.image)?.image || null,
        categories: cats.slice(0, 3).map((c) => String(c.name).trim()),
        products: shown,
      });
    }
    return out;
  } catch (err) {
    console.error('[landingShowcase]', err);
    return [];
  }
}
