// Diseños de SnappyLinks. Cada diseño trae su paleta (se aplica al elegirlo; después el dueño la puede editar con los
// colores de "Diseño y Colores") y su forma de dibujar logo, títulos y botones (components/templates/bio/BioPage.tsx).
// Sin imports: lo usan el panel y la página pública.

export type BioPalette = {
  bg: string;        // snappylink_bg_color
  title: string;     // snappylink_title_color
  desc: string;      // snappylink_desc_color
  btn: string;       // snappylink_btn_color   (cuerpo o borde del botón, según el diseño)
  btnText: string;   // snappylink_btn_text_color
  shadow: string;    // snappylink_shadow_color (sombra, brillo o detalle, según el diseño)
};

// Nombre de cada color en el panel según cómo lo usa el diseño (null = el diseño no lo usa y no se muestra)
export type BioLabels = { btn: string; btnText: string; shadow: string | null };

export type BioTemplate = {
  id: string;
  name: string;
  palette: BioPalette;
  labels: BioLabels;
};

export const BIO_TEMPLATES: BioTemplate[] = [
  { id: 'bio-modern',  name: 'Modern',   palette: { bg: '#ffffff', title: '#000000', desc: '#666666', btn: '#000000', btnText: '#000000', shadow: '#000000' }, labels: { btn: 'Borde', btnText: 'Texto', shadow: 'Sombra' } },
  { id: 'bio-solid',   name: 'Sólido',   palette: { bg: '#F5F5EF', title: '#15160E', desc: '#86877B', btn: '#1BB179', btnText: '#ffffff', shadow: '#1BB179' }, labels: { btn: 'Relleno', btnText: 'Texto', shadow: 'Sombra' } },
  { id: 'bio-glass',   name: 'Glass',    palette: { bg: '#312E81', title: '#ffffff', desc: '#C7D2FE', btn: '#ffffff', btnText: '#ffffff', shadow: '#A5B4FC' }, labels: { btn: 'Vidrio', btnText: 'Texto', shadow: 'Brillo del fondo' } },
  { id: 'bio-dark',    name: 'Dark',     palette: { bg: '#0B0B0F', title: '#ffffff', desc: '#A1A1AA', btn: '#1C1C22', btnText: '#ffffff', shadow: '#A3E635' }, labels: { btn: 'Relleno', btnText: 'Texto', shadow: 'Borde' } },
  { id: 'bio-minimal', name: 'Minimal',  palette: { bg: '#ffffff', title: '#111111', desc: '#777777', btn: '#E5E5E5', btnText: '#111111', shadow: '#111111' }, labels: { btn: 'Líneas', btnText: 'Texto', shadow: null } },
  { id: 'bio-retro',   name: 'Retro',    palette: { bg: '#FFE14D', title: '#000000', desc: '#222222', btn: '#ffffff', btnText: '#000000', shadow: '#000000' }, labels: { btn: 'Relleno', btnText: 'Texto', shadow: 'Borde y sombra' } },
  { id: 'bio-elegant', name: 'Elegante', palette: { bg: '#F7F3EE', title: '#1C1A18', desc: '#8A8278', btn: '#B5863A', btnText: '#1C1A18', shadow: '#B5863A' }, labels: { btn: 'Bordes', btnText: 'Texto', shadow: null } },
  { id: 'bio-neon',    name: 'Neón',     palette: { bg: '#050510', title: '#ffffff', desc: '#9CA3AF', btn: '#22D3EE', btnText: '#22D3EE', shadow: '#22D3EE' }, labels: { btn: 'Borde', btnText: 'Texto', shadow: 'Brillo' } },
  { id: 'bio-soft',    name: 'Soft',     palette: { bg: '#FDF2F8', title: '#831843', desc: '#9D5C7B', btn: '#FBCFE8', btnText: '#831843', shadow: '#F472B6' }, labels: { btn: 'Relleno', btnText: 'Texto', shadow: 'Sombra' } },
  { id: 'bio-card',      name: 'Tarjeta',   palette: { bg: '#E8EDF4', title: '#0F172A', desc: '#64748B', btn: '#F1F5F9', btnText: '#0F172A', shadow: '#ffffff' }, labels: { btn: 'Relleno', btnText: 'Texto', shadow: 'Tarjeta' } },
  { id: 'bio-gradient',  name: 'Degradé',   palette: { bg: '#7C3AED', title: '#ffffff', desc: '#F3E8FF', btn: '#ffffff', btnText: '#6D28D9', shadow: '#EC4899' }, labels: { btn: 'Relleno', btnText: 'Texto', shadow: '2° color del fondo' } },
  { id: 'bio-editorial', name: 'Editorial', palette: { bg: '#F4F1EA', title: '#111111', desc: '#555555', btn: '#111111', btnText: '#111111', shadow: '#C2410C' }, labels: { btn: 'Líneas', btnText: 'Texto', shadow: 'Números' } },
];

export function bioTemplateById(id: unknown): BioTemplate {
  return BIO_TEMPLATES.find((t) => t.id === id) ?? BIO_TEMPLATES[0];
}

// Campos de la base que pisa un diseño al elegirlo
export function paletteToFields(p: BioPalette) {
  return {
    snappylink_bg_color: p.bg,
    snappylink_title_color: p.title,
    snappylink_desc_color: p.desc,
    snappylink_btn_color: p.btn,
    snappylink_btn_text_color: p.btnText,
    snappylink_shadow_color: p.shadow,
  };
}

// ── Botón "Ver menú" que se sincroniza solo con el link del menú ──────────────────────────────────────────────────
// Se guarda con kind: 'menu'. Los creados antes de esto se reconocen por el texto "Menú" y un link a snappy.uno.
export function isMenuLink(link: any): boolean {
  if (!link) return false;
  if (link.kind === 'menu') return true;
  const label = String(link.label ?? '');
  const url = String(link.url ?? '').trim();
  return /men[uú]/i.test(label) && /^(https?:\/\/)?(www\.)?snappy\.uno\/[^/?#]+\/?$/i.test(url);
}

// Links con el del menú apuntando siempre al link actual del menú (aunque lo hayan cambiado después de crear el botón)
export function withMenuLinkSynced(links: any[] | null | undefined, menuSlug: string | null | undefined): any[] {
  if (!Array.isArray(links)) return [];
  if (!menuSlug) return links;
  return links.map((l) => (isMenuLink(l) ? { ...l, kind: 'menu', url: `https://snappy.uno/${menuSlug}` } : l));
}
