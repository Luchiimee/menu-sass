'use client';

import { SlidersHorizontal, Sun, Moon, X, RotateCcw } from 'lucide-react';
import {
  BRAND_PALETTES, DARK_ONLY_TEMPLATES, LIGHT_ONLY_TEMPLATES, brandColumns, luminance, type BrandMode,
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

// Colores de marca: paletas (sugeridas / original) + principal, secundario, acento y fondo claro u oscuro.
// Todo lo demás (textos, tarjetas, categorías) se calcula en lib/brandColors.ts.
export default function BrandColorsPanel({ data, onApply, onOriginal, onFineTune, fineTuneOpen }: Props) {
  const templateId = data.template_id || 'classic';
  const darkOnly = DARK_ONLY_TEMPLATES.includes(templateId);
  const lightOnly = LIGHT_ONLY_TEMPLATES.includes(templateId);
  const primary: string = data.brand_primary || data.theme_color || '#1BB179';
  const secondary: string | null = data.brand_secondary || null;
  const accent: string | null = data.brand_accent || null;
  const mode: BrandMode = darkOnly ? 'dark' : lightOnly ? 'light' : (data.brand_mode || (luminance(data.bg_color || '#ffffff') < 0.4 ? 'dark' : 'light'));

  const apply = (p: string, sec: string | null, acc: string | null, m: BrandMode) => {
    onApply({
      ...brandColumns(templateId, p, sec, acc, m),
      brand_primary: p.toUpperCase(),
      brand_secondary: sec ? sec.toUpperCase() : null,
      brand_accent: acc ? acc.toUpperCase() : null,
      brand_mode: m,
    });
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
          {BRAND_PALETTES.map((p) => (
            <button key={p.name} onClick={() => apply(p.primary, p.secondary, p.accent, p.mode)} className={chip}>
              <Dots colors={[(p.mode === 'dark' && !lightOnly) || darkOnly ? '#1A1A1A' : '#FFFFFF', p.primary, p.secondary, p.accent]} />
              <span className="text-[10px] font-bold text-gray-700">{p.name}</span>
            </button>
          ))}
          <button onClick={onOriginal} className={chip}>
            <RotateCcw size={18} className="text-gray-500" />
            <span className="text-[10px] font-bold text-gray-700">Original</span>
          </button>
        </div>
      </div>

      {/* TU MARCA */}
      <div className="space-y-2">
        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Tu marca</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <BrandSlot label="Principal" hint="Botones, comprar y precios" value={primary} onChange={(v) => apply(v, secondary, accent, mode)} />
          <BrandSlot label="Secundario" hint="Etiquetas, categorías y detalles" value={secondary} fallback="#1D4F82"
            onChange={(v) => apply(primary, v, accent, mode)} onClear={() => apply(primary, null, accent, mode)} />
          <BrandSlot label="Acento" hint="Promos, descuentos y destacado" value={accent} fallback="#F2C94C"
            onChange={(v) => apply(primary, secondary, v, mode)} onClear={() => apply(primary, secondary, null, mode)} />
          <div className="flex flex-col gap-1.5 p-3 rounded-2xl border border-gray-200">
            <div className="flex gap-1 bg-gray-100 p-1 rounded-xl">
              {(['light', 'dark'] as BrandMode[]).map((m) => (
                <button key={m} disabled={(darkOnly && m === 'light') || (lightOnly && m === 'dark')} onClick={() => apply(primary, secondary, accent, m)}
                  className={`flex-1 h-8 rounded-lg flex items-center justify-center transition-all ${mode === m ? 'bg-white shadow text-gray-900' : 'text-gray-400'} disabled:opacity-30`}>
                  {m === 'light' ? <Sun size={14} /> : <Moon size={14} />}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-black text-gray-900 text-center">Fondo {mode === 'dark' ? 'oscuro' : 'claro'}</span>
            <span className="text-[9px] text-gray-400 text-center leading-tight">{darkOnly ? 'Esta plantilla es oscura' : lightOnly ? 'Esta plantilla es clara' : 'Fondo y tarjetas se arman solos'}</span>
          </div>
        </div>
        <p className="text-[10px] text-gray-400">Secundario y acento son opcionales. Los textos, bordes y el abierto/cerrado se ajustan solos para que siempre se lean.</p>
      </div>

      <button onClick={onFineTune} className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-gray-200 text-[11px] font-bold text-gray-600 hover:bg-gray-50">
        <SlidersHorizontal size={14} /> {fineTuneOpen ? 'Ocultar ajuste color por color' : 'Ajustar color por color'}
      </button>
    </section>
  );
}

function BrandSlot({ label, hint, value, fallback, onChange, onClear }: {
  label: string; hint: string; value: string | null; fallback?: string; onChange: (v: string) => void; onClear?: () => void;
}) {
  return (
    <label className="relative flex flex-col items-center gap-1.5 p-3 rounded-2xl border border-gray-200 cursor-pointer hover:border-fresco">
      <span className="w-full h-10 rounded-xl border border-gray-100 flex items-center justify-center text-[9px] text-gray-400"
        style={{ background: value || 'repeating-linear-gradient(45deg,#f3f4f6,#f3f4f6 6px,#fff 6px,#fff 12px)' }}>
        {!value && 'Opcional'}
      </span>
      <span className="text-[11px] font-black text-gray-900">{label}</span>
      <span className="text-[9px] text-gray-400 text-center leading-tight">{hint}</span>
      <input type="color" value={value || fallback || '#000000'} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" />
      {value && onClear && (
        <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClear(); }}
          className="absolute top-1.5 right-1.5 z-10 p-1 rounded-full bg-white shadow text-gray-500" title={`Quitar ${label.toLowerCase()}`}>
          <X size={10} />
        </button>
      )}
    </label>
  );
}
