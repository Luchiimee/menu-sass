'use client';

import { useState } from 'react';
import { Sparkles, SlidersHorizontal, Sun, Moon, X, RotateCcw } from 'lucide-react';
import {
  BRAND_PALETTES, DARK_ONLY_TEMPLATES, brandColumns, colorsFromLogo, luminance, type BrandMode,
} from '@/lib/brandColors';

type Props = {
  data: any;
  onApply: (cols: Record<string, any>) => void;
  onOriginal: () => void;
  onFineTune: () => void;
  fineTuneOpen: boolean;
};

const Dots = ({ colors }: { colors: string[] }) => (
  <div className="flex -space-x-1.5">
    {colors.map((c, i) => (
      <span key={i} className="w-5 h-5 rounded-full border-2 border-white ring-1 ring-gray-200 shadow-sm" style={{ background: c }} />
    ))}
  </div>
);

// Colores de marca: paletas (logo / sugeridas / original) + principal, secundario y fondo claro u oscuro.
// Todo lo demás (textos, tarjetas, categorías) se calcula en lib/brandColors.ts.
export default function BrandColorsPanel({ data, onApply, onOriginal, onFineTune, fineTuneOpen }: Props) {
  const templateId = data.template_id || 'classic';
  const darkOnly = DARK_ONLY_TEMPLATES.includes(templateId);
  const primary: string = data.brand_primary || data.theme_color || '#1BB179';
  const secondary: string | null = data.brand_secondary || null;
  const mode: BrandMode = darkOnly ? 'dark' : (data.brand_mode || (luminance(data.bg_color || '#ffffff') < 0.4 ? 'dark' : 'light'));

  const [logoPalettes, setLogoPalettes] = useState<{ primary: string; secondary: string | null; mode: BrandMode }[] | null>(null);
  const [readingLogo, setReadingLogo] = useState(false);

  const apply = (p: string, s: string | null, m: BrandMode) => {
    onApply({ ...brandColumns(templateId, p, s, m), brand_primary: p.toUpperCase(), brand_secondary: s ? s.toUpperCase() : null, brand_mode: m });
  };

  const readLogo = async () => {
    if (!data.logo_url) return;
    setReadingLogo(true);
    const cols = await colorsFromLogo(data.logo_url);
    setReadingLogo(false);
    if (!cols.length) { setLogoPalettes([]); return; }
    const [a, b] = cols;
    const list: { primary: string; secondary: string | null; mode: BrandMode }[] = [
      { primary: a, secondary: b || null, mode: darkOnly ? 'dark' : 'light' },
      { primary: a, secondary: b || null, mode: 'dark' },
    ];
    if (b) list.push({ primary: b, secondary: a, mode: darkOnly ? 'dark' : 'light' });
    setLogoPalettes(list.filter((p, i, arr) => arr.findIndex((q) => q.primary === p.primary && q.mode === p.mode) === i));
  };

  const chip = 'shrink-0 flex flex-col items-center gap-1.5 px-3 py-2.5 rounded-2xl border border-gray-200 bg-white hover:border-fresco active:scale-95 transition-all';

  return (
    <section className="space-y-5 bg-white p-5 rounded-[2rem] border border-gray-100 shadow-sm">
      <div>
        <h3 className="font-black text-sm text-gray-900">Colores</h3>
        <p className="text-[11px] text-gray-400">Elegí una paleta o poné los colores de tu marca: el menú se arma solo para que todo se lea bien.</p>
      </div>

      {/* PALETAS */}
      <div className="space-y-2">
        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Paletas</p>
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {data.logo_url && logoPalettes === null && (
            <button onClick={readLogo} disabled={readingLogo} className={`${chip} border-dashed`}>
              <Sparkles size={18} className="text-fresco" />
              <span className="text-[10px] font-bold text-gray-700">{readingLogo ? 'Leyendo…' : 'Desde tu logo'}</span>
            </button>
          )}
          {logoPalettes?.map((p, i) => (
            <button key={'logo' + i} onClick={() => apply(p.primary, p.secondary, p.mode)} className={chip}>
              <Dots colors={[p.mode === 'dark' ? '#1A1A1A' : '#FFFFFF', p.primary, ...(p.secondary ? [p.secondary] : [])]} />
              <span className="text-[10px] font-bold text-gray-700">Tu logo {i + 1}</span>
            </button>
          ))}
          {BRAND_PALETTES.map((p) => (
            <button key={p.name} onClick={() => apply(p.primary, p.secondary, p.mode)} className={chip}>
              <Dots colors={[p.mode === 'dark' || darkOnly ? '#1A1A1A' : '#FFFFFF', p.primary, p.secondary]} />
              <span className="text-[10px] font-bold text-gray-700">{p.name}</span>
            </button>
          ))}
          <button onClick={onOriginal} className={chip}>
            <RotateCcw size={18} className="text-gray-500" />
            <span className="text-[10px] font-bold text-gray-700">Original</span>
          </button>
        </div>
        {logoPalettes && logoPalettes.length === 0 && (
          <p className="text-[11px] text-brasa">No pudimos sacar colores de tu logo (puede ser blanco y negro). Elegilos abajo.</p>
        )}
      </div>

      {/* TU MARCA */}
      <div className="space-y-2">
        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Tu marca</p>
        <div className="grid grid-cols-3 gap-2">
          <label className="relative flex flex-col items-center gap-1.5 p-3 rounded-2xl border border-gray-200 cursor-pointer hover:border-fresco">
            <span className="w-full h-10 rounded-xl border border-gray-100" style={{ background: primary }} />
            <span className="text-[11px] font-black text-gray-900">Principal</span>
            <span className="text-[9px] text-gray-400 text-center leading-tight">Botones, precios y lo que resalta</span>
            <input type="color" value={primary} onChange={(e) => apply(e.target.value, secondary, mode)} className="absolute inset-0 opacity-0 cursor-pointer" />
          </label>
          <label className="relative flex flex-col items-center gap-1.5 p-3 rounded-2xl border border-gray-200 cursor-pointer hover:border-fresco">
            <span className="w-full h-10 rounded-xl border border-gray-100 flex items-center justify-center text-[9px] text-gray-400"
              style={{ background: secondary || 'repeating-linear-gradient(45deg,#f3f4f6,#f3f4f6 6px,#fff 6px,#fff 12px)' }}>
              {!secondary && 'Opcional'}
            </span>
            <span className="text-[11px] font-black text-gray-900">Secundario</span>
            <span className="text-[9px] text-gray-400 text-center leading-tight">Promo, destacado y detalles</span>
            <input type="color" value={secondary || '#F2C94C'} onChange={(e) => apply(primary, e.target.value, mode)} className="absolute inset-0 opacity-0 cursor-pointer" />
            {secondary && (
              <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); apply(primary, null, mode); }}
                className="absolute top-1.5 right-1.5 z-10 p-1 rounded-full bg-white shadow text-gray-500" title="Quitar secundario">
                <X size={10} />
              </button>
            )}
          </label>
          <div className="flex flex-col gap-1.5 p-3 rounded-2xl border border-gray-200">
            <div className="flex gap-1 bg-gray-100 p-1 rounded-xl">
              {(['light', 'dark'] as BrandMode[]).map((m) => (
                <button key={m} disabled={darkOnly && m === 'light'} onClick={() => apply(primary, secondary, m)}
                  className={`flex-1 h-8 rounded-lg flex items-center justify-center transition-all ${mode === m ? 'bg-white shadow text-gray-900' : 'text-gray-400'} disabled:opacity-30`}>
                  {m === 'light' ? <Sun size={14} /> : <Moon size={14} />}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-black text-gray-900 text-center">Fondo {mode === 'dark' ? 'oscuro' : 'claro'}</span>
            <span className="text-[9px] text-gray-400 text-center leading-tight">{darkOnly ? 'Esta plantilla es oscura' : 'Textos y tarjetas se adaptan'}</span>
          </div>
        </div>
      </div>

      <button onClick={onFineTune} className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-gray-200 text-[11px] font-bold text-gray-600 hover:bg-gray-50">
        <SlidersHorizontal size={14} /> {fineTuneOpen ? 'Ocultar ajuste color por color' : 'Ajustar color por color'}
      </button>
    </section>
  );
}
