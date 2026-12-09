// Temáticas por fecha del menú (y de SnappyLinks si el dueño lo elige). Sin imports: lo usan el panel y la página.
//   restaurants.season_theme  'navidad' | 'anionuevo' | 'halloween' | null
//   restaurants.season_until  hasta cuándo se muestra (después se apaga sola)
//   restaurants.season_bio    también en SnappyLinks

export type SeasonTheme = 'navidad' | 'anionuevo' | 'halloween';

export const SEASONS: { id: SeasonTheme; name: string; emoji: string; desc: string }[] = [
  { id: 'navidad', name: 'Navidad', emoji: '🎄', desc: 'Cae nieve al entrar y quedan adornos navideños en las esquinas.' },
  { id: 'anionuevo', name: 'Año Nuevo', emoji: '🥂', desc: 'Lluvia de confeti al entrar y estrellas que brillan en las esquinas.' },
  { id: 'halloween', name: 'Halloween', emoji: '🎃', desc: 'Murciélagos al entrar, una telaraña y una arañita en las esquinas.' },
];

export function isSeasonTheme(v: unknown): v is SeasonTheme {
  return v === 'navidad' || v === 'anionuevo' || v === 'halloween';
}

// Temática vigente (o null): elegida y sin fecha de fin vencida.
export function activeSeason(r: { season_theme?: unknown; season_until?: unknown } | null | undefined, now = new Date()): SeasonTheme | null {
  if (!r || !isSeasonTheme(r.season_theme)) return null;
  if (r.season_until) {
    const t = new Date(String(r.season_until)).getTime();
    if (!Number.isNaN(t) && t <= now.getTime()) return null;
  }
  return r.season_theme;
}

const AR = '-03:00';
const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

// Fecha de fin sugerida (día en que se apaga, a las 00:00 de Argentina): Navidad → 7/1, Año Nuevo → 3/1, Halloween → 2/11.
export function suggestedUntil(theme: SeasonTheme, now = new Date()): string {
  const y = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric' }).format(now));
  const m = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', month: 'numeric' }).format(now));
  if (theme === 'halloween') return `${ymd(m >= 11 ? y + 1 : y, 11, 2)}T00:00:00${AR}`;
  if (theme === 'anionuevo') return `${ymd(m === 1 ? y : y + 1, 1, 3)}T00:00:00${AR}`;
  return `${ymd(m === 1 ? y : y + 1, 1, 7)}T00:00:00${AR}`;
}
