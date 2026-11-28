'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Minus, Plus, Search, Store, AlertCircle, ChevronDown } from 'lucide-react';
import CartFooter from '../../CartFooter';
import { useCart } from '@/context/CartContext';
import { getOptimizedImageUrl } from '@/lib/imageUtils';
import { getProductDisplayPrice } from '@/lib/productPricing';
import { flavorsOf, isIceCreamProduct, money, sizeLimits, sumCounts, trimCounts } from './iceCream';

type Variant = 'soft' | 'grid';
interface Props {
  variant: Variant;
  restaurant: any;
  products: any[];
  categories?: any[];
  fetchedExtras?: any[];
  isOpen?: boolean;
  isMockup?: boolean;
  setShowInfo?: (v: boolean) => void;
  mesaLabel?: string | null;
  onAddToCart: (product: any, qty?: number, extras?: any[]) => void;
}

// Colores base de cada diseño; el local puede pisarlos desde Personalizar.
function themeFor(variant: Variant, r: any) {
  const grid = variant === 'grid';
  const accent = r?.theme_color || (grid ? '#A8C686' : '#D6336C');
  return {
    grid, accent,
    bg: r?.bg_color || (grid ? '#1D1411' : '#FFF7F2'),
    text: r?.text_color || (grid ? '#F6EBDD' : '#2B1B22'),
    muted: r?.description_color || (grid ? '#B9A692' : '#8A6B76'),
    card: r?.card_color || (grid ? '#2A1D18' : '#FFFFFF'),
    cardBorder: grid ? 'transparent' : '#F3E2E8',
    name: r?.card_name_color || (grid ? '#F6EBDD' : '#2B1B22'),
    btnBg: r?.card_btn_bg || accent,
    btnText: r?.card_btn_text || (grid ? '#1D2A12' : '#FFFFFF'),
    head: grid ? '#1D1411' : '#FFFFFF',
    line: grid ? '#3A2A22' : '#F3E2E8',
    track: grid ? '#3A2A22' : '#F3E2E8',
    soft: grid ? '#2A1D18' : '#FDE8EF',
  };
}

// Color de la "bocha" de cada sabor, estable por nombre (los sabores no guardan color).
const SCOOPS = ['#C98A4B', '#F4E2B8', '#EFC25A', '#6B3E2B', '#A8C686', '#F0657F', '#D8E36A', '#F6A93B', '#8A5A3C', '#E8B4C8', '#9BD0E0'];
const scoopColor = (name: string) => {
  let h = 0; for (const c of name || '') h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return SCOOPS[h % SCOOPS.length];
};

// Cantidad en el carrito de un producto simple (mismo comportamiento que las otras plantillas).
function Qty({ p, price, T, blocked, onBlocked }: any) {
  const { productUnits, stepProduct } = useCart();
  const n = productUnits(p.id);
  const item = { ...p, price };
  const step = (d: number) => { if (blocked) return onBlocked(); stepProduct(item, d); };
  return (
    <div className="flex items-center gap-1.5">
      {n > 0 && (
        <>
          <button aria-label={`Quitar ${p.name}`} onClick={() => step(-1)} className="w-9 h-9 rounded-xl border flex items-center justify-center active:scale-90 transition-all" style={{ borderColor: T.line, color: T.name }}><Minus size={14} strokeWidth={3} /></button>
          <span className="min-w-[18px] text-center font-black text-base" style={{ color: T.name }}>{n}</span>
        </>
      )}
      <button aria-label={`Agregar ${p.name}`} onClick={() => step(1)} className="w-9 h-9 rounded-xl flex items-center justify-center active:scale-90 transition-all" style={{ background: T.btnBg, color: T.btnText }}><Plus size={16} strokeWidth={3} /></button>
    </div>
  );
}

function Builder({ product, T, flavors, isOpen, isMockup, onAddToCart, onClosed }: any) {
  const variations: any[] = product.variations || [];
  // Sin tamaño preseleccionado (en la galería sí, para que el mockup muestre los sabores).
  const [size, setSize] = useState<number | null>(isMockup ? 0 : null);
  const [cat, setCat] = useState('');
  const [nudge, setNudge] = useState(false);
  const sizesRef = useRef<HTMLDivElement | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [search, setSearch] = useState('');
  const [confirmOne, setConfirmOne] = useState(false);
  const [fly, setFly] = useState<string | null>(null);
  const { cart: cartLines } = useCart();
  const v = size !== null ? variations[size] : null;
  const { min, max } = v ? sizeLimits(v) : { min: 1, max: 0 };
  const total = sumCounts(counts);
  const picked = Object.keys(counts).filter((k) => counts[k] > 0);
  const ok = total >= min;
  const full = total >= max;

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, any[]>();
    flavors
      .filter((f: any) => !q || (f.name || '').toLowerCase().includes(q))
      .forEach((f: any) => {
        const k = (f.category || '').trim() || 'Sabores';
        if (cat && k !== cat) return;
        map.set(k, [...(map.get(k) || []), f]);
      });
    return Array.from(map.entries());
  }, [flavors, search, cat]);
  const catNames = useMemo(() => Array.from(new Set(flavors.map((f: any) => (f.category || '').trim() || 'Sabores'))) as string[], [flavors]);

  const pickedOf = (c: Record<string, number>) => Object.keys(c).filter((k) => c[k] > 0);
  const add = (c: Record<string, number> = counts) => {
    if (!v || size === null) return;
    const extras = pickedOf(c).map((id) => {
      const f = flavors.find((x: any) => String(x.id) === id);
      return { id, name: f?.name || '', price: 0, quantity: c[id], flavor: true };
    });
    onAddToCart({ ...product, id: `${product.id}-${size}`, name: `${product.name} (${v.label})`, price: Number(v.price) }, 1, extras);
    setFly(`${sumCounts(c)} de ${max}`); setTimeout(() => setFly(null), 650);
    // Cada helado empieza de cero: sin tamaño ni sabores elegidos.
    setCounts({}); setConfirmOne(false); setSearch(''); setSize(isMockup ? 0 : null);
  };
  // Al completar los sabores del tamaño el pedido sube solo al carrito (igual que un producto normal).
  const go = (c: Record<string, number> = counts) => {
    if (!isOpen && !isMockup) return onClosed();
    if (sumCounts(c) < min) return;
    // Antes de sumar: confirmar si pidió un solo gusto o menos sabores que el máximo del tamaño.
    if ((pickedOf(c).length === 1 && sumCounts(c) > 1) || sumCounts(c) < max) { setCounts(c); return setConfirmOne(true); }
    add(c);
  };
  const inc = (f: any) => {
    if (!v) {
      sizesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setNudge(true); setTimeout(() => setNudge(false), 1400);
      return;
    }
    if (f.is_available === false || full) return;
    const next = { ...counts, [f.id]: (counts[f.id] || 0) + 1 };
    setCounts(next);
    if (sumCounts(next) >= max) go(next);
  };
  const dec = (f: any) => setCounts({ ...counts, [f.id]: Math.max(0, (counts[f.id] || 0) - 1) });
  const lone = picked.length === 1 && total > 1 ? flavors.find((x: any) => String(x.id) === picked[0]) : null;

  const Step = ({ f }: any) => {
    const n = counts[f.id] || 0;
    const off = f.is_available === false;
    const disabled = off || full || !v;
    return (
      <div className="flex items-center gap-1.5">
        {n > 0 && (
          <>
            <button aria-label="Quitar" onClick={() => dec(f)} className="w-9 h-9 rounded-xl border flex items-center justify-center active:scale-90 transition-all" style={{ borderColor: T.line, color: T.name, background: 'transparent' }}><Minus size={14} strokeWidth={3} /></button>
            <span className="min-w-[18px] text-center font-black text-base" style={{ color: T.name }}>{n}</span>
          </>
        )}
        <button aria-label="Agregar" onClick={() => inc(f)} className="w-9 h-9 rounded-xl flex items-center justify-center active:scale-90 transition-all" style={{ background: disabled ? (T.grid ? '#4A3A31' : '#E4CCD5') : T.btnBg, color: disabled ? (T.grid ? '#8A7868' : '#fff') : T.btnText }}><Plus size={14} strokeWidth={3} /></button>
      </div>
    );
  };

  return (
    <section className="rounded-[2rem] p-5" style={{ background: T.grid ? 'transparent' : 'transparent' }}>
      <div className="flex items-baseline justify-between mb-2">
        <h2 className="font-black text-lg leading-none" style={{ color: T.text }}>{product.name}</h2>
      </div>
      {product.description && <p className="text-xs mb-3" style={{ color: T.muted }}>{product.description}</p>}

      <p className="text-[11px] font-black uppercase tracking-widest mb-2" style={{ color: T.muted }}>1 · Elegí el tamaño</p>
      <div ref={sizesRef} className="grid gap-2 mb-5 rounded-2xl transition-shadow" style={{ boxShadow: nudge ? `0 0 0 3px ${T.accent}` : 'none', gridTemplateColumns: `repeat(${Math.min(variations.length, 4)}, minmax(0,1fr))` }}>
        {variations.map((x, i) => {
          const on = i === size;
          return (
            <button key={i} onClick={() => { setSize(i); setCounts(trimCounts(counts, sizeLimits(x).max)); }}
              className="py-3 rounded-2xl text-center border-2 transition-all active:scale-95"
              style={{ borderColor: on ? T.accent : T.line, background: on ? (T.grid ? T.accent : T.soft) : T.card, color: on ? (T.grid ? '#1D2A12' : T.name) : T.name }}>
              <span className="block font-black text-base leading-none">{x.label}</span>
              <span className="block text-xs font-semibold mt-1 opacity-80">{money(Number(x.price))}</span>
            </button>
          );
        })}
      </div>

      <div className="pt-2 pb-2.5 mb-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between mb-1">
              <p className="text-[11px] font-black uppercase tracking-widest" style={{ color: T.muted }}>2 · Elegí los sabores</p>
              <span className="font-black text-sm" style={{ color: T.grid ? T.accent : T.name }}>{v ? `${total} de ${max}` : 'Elegí un tamaño'}</span>
            </div>
            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: T.track }}>
              <div className="h-full rounded-full transition-all" style={{ width: `${max ? (total / max) * 100 : 0}%`, background: T.accent }} />
            </div>
          </div>
        </div>
      </div>
      <p className="text-xs mb-3" style={{ color: T.muted }}>
        {!v ? 'Elegí primero el tamaño para empezar a sumar sabores.' : <>{min === max ? `Elegí ${max} sabor${max > 1 ? 'es' : ''}.` : `Elegí de ${min} a ${max} sabores.`} Podés repetir el mismo.</>}
      </p>

      {catNames.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1 mb-3 -mx-1 px-1" style={{ scrollbarWidth: 'none' }}>
          {['', ...catNames].map((c) => {
            const on = cat === c;
            return (
              <button key={c || 'todos'} onClick={() => setCat(c)} className="shrink-0 px-3.5 py-1.5 rounded-full text-xs font-black border-2 transition-all active:scale-95"
                style={{ borderColor: on ? T.accent : T.line, background: on ? (T.grid ? T.accent : T.soft) : 'transparent', color: on ? (T.grid ? '#1D2A12' : T.name) : T.muted }}>
                {c || 'Todos'}
              </button>
            );
          })}
        </div>
      )}

      {flavors.length > 8 && (
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2" size={15} color={T.muted} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar sabor..." className="w-full rounded-2xl py-2.5 pl-9 pr-3 text-xs font-bold outline-none border" style={{ background: T.card, borderColor: T.line, color: T.name }} />
        </div>
      )}

      {groups.map(([title, list]) => (
        <div key={title} className="mb-4">
          <h3 className="font-black text-sm mb-2" style={{ color: T.text }}>{title}</h3>
          {T.grid ? (
            <div className="grid grid-cols-2 gap-3">
              {list.map((f: any) => {
                const n = counts[f.id] || 0; const off = f.is_available === false;
                return (
                  <div key={f.id} className="p-3.5 rounded-[1.4rem] border-2" style={{ background: T.card, borderColor: n > 0 ? T.accent : 'transparent', opacity: off ? 0.5 : 1 }}>
                    {f.image_url
                      ? <img src={f.image_url} alt={f.name} loading="lazy" className="w-full h-24 object-cover rounded-2xl" />
                      : <div className="h-14 rounded-t-[2rem] rounded-b-2xl" style={{ background: scoopColor(f.name), boxShadow: 'inset 0 -8px 0 rgba(0,0,0,.14)' }} />}
                    <p className="font-bold text-sm leading-tight mt-2.5 min-h-[34px]" style={{ color: T.name }}>{f.name}</p>
                    <p className="text-[11px] mt-0.5" style={{ color: off ? '#FF8A7A' : T.muted }}>{off ? 'Se terminó hoy' : n > 0 ? 'En tu pote' : 'Disponible'}</p>
                    <div className="mt-2.5 flex justify-end"><Step f={f} /></div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-[1.4rem] overflow-hidden border" style={{ background: T.card, borderColor: T.cardBorder }}>
              {list.map((f: any, i: number) => {
                const off = f.is_available === false;
                return (
                  <div key={f.id} className="flex items-center justify-between px-3.5 py-2.5" style={{ borderTop: i ? `1px solid ${T.line}` : 'none', opacity: off ? 0.55 : 1 }}>
                    <div className="flex items-center gap-3 min-w-0">
                      {f.image_url
                        ? <img src={f.image_url} alt={f.name} loading="lazy" className="w-10 h-10 rounded-full object-cover shrink-0" />
                        : <span className="w-7 h-7 rounded-full shrink-0" style={{ background: scoopColor(f.name), boxShadow: 'inset 0 -4px 0 rgba(0,0,0,.12)' }} />}
                      <div className="min-w-0">
                        <p className="font-semibold text-[15px] leading-tight" style={{ color: T.name }}>{f.name}</p>
                        <p className="text-[11px]" style={{ color: off ? '#B42318' : T.muted }}>{off ? 'Se terminó hoy' : (counts[f.id] || 0) > 0 ? 'Elegido' : 'Disponible'}</p>
                      </div>
                    </div>
                    <Step f={f} />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ))}
      {groups.length === 0 && <p className="text-center text-xs py-6 font-bold" style={{ color: T.muted }}>No encontramos ese sabor.</p>}



      {(total > 0 || fly) && !confirmOne && (
        <div className="fixed inset-x-0 z-[105] pointer-events-none flex justify-center" style={{ bottom: (cartLines?.length || 0) > 0 ? '6.75rem' : '1.5rem' }}>
          <style>{`@keyframes iceFly{0%{transform:translateY(0) scale(1);opacity:1}100%{transform:translateY(${(cartLines?.length || 0) > 0 ? 70 : 0}px) scale(.2);opacity:0}}`}</style>
          <div className="w-full max-w-md px-6 flex justify-end">
            {fly ? (
              <div className="h-11 px-4 rounded-full flex items-center font-black text-sm shadow-2xl whitespace-nowrap" style={{ background: T.btnBg, color: T.btnText, animation: 'iceFly .6s ease-in forwards', transformOrigin: 'right center' }}>{fly}</div>
            ) : ok && total < max ? (
              <button onClick={() => go()} className="pointer-events-auto h-11 pl-3 pr-4 rounded-full flex items-center gap-2 font-black text-sm shadow-2xl active:scale-95 transition-all whitespace-nowrap" style={{ background: T.btnBg, color: T.btnText }}>
                <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs" style={{ background: 'rgba(0,0,0,.15)' }}>{total}</span>
                Agregar
              </button>
            ) : (
              <div className="h-11 px-4 rounded-full flex items-center gap-2 font-black text-sm shadow-2xl border whitespace-nowrap" style={{ background: T.card, borderColor: T.cardBorder, color: T.name }}>
                {total} de {max}
              </div>
            )}
          </div>
        </div>
      )}

      {confirmOne && v && (
        <div className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center">
          <div className="absolute inset-0 bg-black/55" onClick={() => setConfirmOne(false)} />
          <div className="relative w-full max-w-md bg-white text-[#2B1B22] rounded-t-[2rem] sm:rounded-[2rem] p-6 animate-in slide-in-from-bottom duration-300">
            <div className="w-12 h-12 rounded-2xl bg-[#FDE8EF] text-[#D6336C] flex items-center justify-center mb-3"><AlertCircle size={26} /></div>
            <h3 className="font-black text-xl leading-tight mb-2">{lone ? 'Estás pidiendo un solo gusto' : `Estás pidiendo ${total} ${total === 1 ? 'sabor' : 'sabores'}`}</h3>
            <p className="text-[15px] leading-snug text-[#5B4350] mb-5">{lone ? `Se te va a enviar ${v.label} de ${lone.name} solamente. ¿Estás de acuerdo?` : `Elegiste ${total} de ${max} sabores posibles para ${v.label}. ¿Querés continuar así?`}</p>
            <button onClick={() => add()} className="w-full h-12 rounded-2xl bg-[#D6336C] text-white font-black mb-2.5">Sí, continuar</button>
            <button onClick={() => setConfirmOne(false)} className="w-full h-12 rounded-2xl border border-[#F0C9D6] font-bold">Elegir más sabores</button>
          </div>
        </div>
      )}
    </section>
  );
}

export default function IceCreamMenu({ variant, restaurant, products, categories = [], fetchedExtras = [], isOpen = true, isMockup = false, setShowInfo, mesaLabel = null, onAddToCart }: Props) {
  const T = themeFor(variant, restaurant);
  const [closed, setClosed] = useState(false);
  const [pick, setPick] = useState<any>(null);
  // Con QR de mesa el cliente está en el local: se ve como un menú normal (todo abierto, helado por bochas).
  // Con el link común (casa / delivery): armador por kilo primero y el resto del menú plegado.
  const isMesa = !!mesaLabel;
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuCat, setMenuCat] = useState('');
  const headerRef = useRef<HTMLElement | null>(null);
  const [headerH, setHeaderH] = useState(0);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const measure = () => setHeaderH(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const hasSizes = (p: any) => p.sale_type === 'peso' && Array.isArray(p.variations) && p.variations.length > 0;
  const addSized = (p: any, v: any, idx: number) => {
    onAddToCart({ ...p, id: `${p.id}-${idx}`, name: `${p.name} (${v.label})`, price: Number(v.price) }, 1, []);
    setPick(null);
  };
  const builders = (products || []).filter(isIceCreamProduct).filter((p: any) => {
    const ch = p.ice_channel || 'both';
    return isMockup || ch === 'both' || (isMesa ? ch === 'mesa' : ch === 'delivery');
  });
  const others = (products || []).filter((p: any) => p && p.id && !isIceCreamProduct(p)).filter((p: any) => {
    const ch = p.ice_channel || 'both';
    return isMockup || ch === 'both' || (isMesa ? ch === 'mesa' : ch === 'delivery');
  });
  // El menú propio de la heladería se ordena por categoría (Cafetería, Tortas, Bebidas…).
  const otherGroups: [string, any[]][] = (() => {
    const order = (categories || []).filter((c: any) => (c.name || '').toLowerCase() !== 'general');
    const used = new Set<string>();
    const out: [string, any[]][] = [];
    order.forEach((c: any) => {
      const list = others.filter((p: any) => String(p.category_id) === String(c.id));
      if (list.length) { out.push([c.name, list]); list.forEach((p: any) => used.add(String(p.id))); }
    });
    const rest = others.filter((p: any) => !used.has(String(p.id)));
    if (rest.length) out.push([out.length ? 'Otros' : 'Aparte', rest]);
    return out;
  })();

  return (
    <div className="flex flex-col min-h-screen font-sans relative" style={{ background: T.bg, color: T.text }}>
      <header ref={headerRef} className="px-5 pt-10 pb-5 sticky top-0 z-30 border-b" style={{ background: T.head, borderColor: T.line }}>
        <div className="flex items-center justify-between mb-4">
          <div className="px-4 py-1.5 rounded-full font-black uppercase italic tracking-widest text-[9px] flex items-center gap-1.5 text-white"
            style={{ backgroundColor: mesaLabel ? '#d97706' : isOpen ? '#10b981' : '#ef4444' }}>
            <span className={`w-1.5 h-1.5 rounded-full bg-white ${isOpen && !mesaLabel ? 'animate-pulse' : ''}`} />
            {mesaLabel ? `📍 ${mesaLabel}` : isOpen ? 'Abierto' : 'Cerrado'}
          </div>
          {setShowInfo && (
            <button onClick={() => setShowInfo(true)} aria-label="Información del local" className="w-11 h-11 rounded-full border flex items-center justify-center shadow-sm active:scale-95 transition-all" style={{ background: T.card, borderColor: T.line, color: T.accent }}>
              <Store size={22} />
            </button>
          )}
        </div>
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl overflow-hidden flex items-center justify-center text-white text-3xl shrink-0 shadow-md border-2 border-white/80" style={{ background: T.accent }}>
            {restaurant?.logo_url ? <img src={getOptimizedImageUrl(restaurant.logo_url, 150, 75, 150, 'cover')} className="w-full h-full object-cover" alt="Logo" /> : '🍦'}
          </div>
          <div className="min-w-0">
            <h1 className="font-black text-[22px] leading-none tracking-tight" style={{ color: T.text }}>{restaurant?.name || 'Mi Heladería'}</h1>
            {restaurant?.description && <p className="text-xs mt-1.5 leading-snug" style={{ color: T.muted }}>{restaurant.description}</p>}
          </div>
        </div>
      </header>

      <main className="flex-1 pb-32">
        {restaurant?.show_promo && restaurant?.promo_message && (
          <div className="mx-5 mt-5 p-3.5 rounded-2xl text-[11px] font-black text-center border-2 border-dashed" style={{ background: restaurant.promo_bg_color || T.soft, color: restaurant.promo_text_color || T.accent, borderColor: T.accent + '55' }}>
            {restaurant.promo_message}
          </div>
        )}

        {otherGroups.length > 0 && (
          <section className="px-5 mt-5">
            {!isMesa && <button onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} className="w-full flex items-center justify-between px-4 h-14 rounded-2xl border active:scale-[0.99] transition-all" style={{ background: T.card, borderColor: T.cardBorder, color: T.text }}>
              <span className="font-black text-[15px]">Resto del menú <span className="font-bold opacity-60">· {others.length}</span></span>
              <ChevronDown size={18} className={`transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
            </button>}
            {(menuOpen || isMesa) && (otherGroups.length > 1 || (isMesa && builders.length > 0)) && (
              <div className="flex gap-2 overflow-x-auto pt-4 pb-1 -mx-1 px-1" style={{ scrollbarWidth: 'none' }}>
                {['', ...otherGroups.map(([t]) => t), ...(isMesa && builders.length ? ['Helados'] : [])].map((c) => {
                  const on = menuCat === c;
                  return (
                    <button key={c || 'todos'} onClick={() => setMenuCat(c)} className="shrink-0 px-3.5 py-1.5 rounded-full text-xs font-black border-2 transition-all active:scale-95"
                      style={{ borderColor: on ? T.accent : T.line, background: on ? (T.grid ? T.accent : T.soft) : 'transparent', color: on ? (T.grid ? '#1D2A12' : T.name) : T.muted }}>
                      {c || 'Todos'}
                    </button>
                  );
                })}
              </div>
            )}
            {(menuOpen || isMesa) && <div className={isMesa ? '-mx-5' : 'pt-2 -mx-5'}>
        {otherGroups.filter(([title]) => !menuCat || menuCat === title).map(([title, list]) => (
          <section key={title} className="px-5 mt-2 mb-4">
            <h2 className="font-black text-lg mb-3" style={{ color: T.text }}>{title}</h2>
            <div className="rounded-[1.4rem] overflow-hidden border" style={{ background: T.card, borderColor: T.cardBorder }}>
              {list.map((p: any, i: number) => {
                const price = getProductDisplayPrice(p);
                return (
                  <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-3" style={{ borderTop: i ? `1px solid ${T.line}` : 'none' }}>
                    <div className="flex items-center gap-3 min-w-0">
                      {p.image_url && <img src={p.image_url} alt={p.name} loading="lazy" className="w-14 h-14 rounded-xl object-cover shrink-0" />}
                      <div className="min-w-0">
                        <p className="font-semibold text-[15px] leading-tight" style={{ color: T.name }}>{p.name}</p>
                        {p.description && <p className="text-[11px] mt-0.5" style={{ color: T.muted }}>{p.description}</p>}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-black text-sm" style={{ color: T.name }}>{price.isFrom ? 'Desde ' : ''}{money(price.amount)}</span>
                      {hasSizes(p) || isMockup
                        ? <button aria-label={`Agregar ${p.name}`} onClick={() => { if (!isOpen && !isMockup) return setClosed(true); if (hasSizes(p)) return setPick(p); onAddToCart({ ...p, price: price.amount }, 1, []); }} className="w-9 h-9 rounded-xl flex items-center justify-center active:scale-90 transition-all" style={{ background: T.btnBg, color: T.btnText }}><Plus size={16} strokeWidth={3} /></button>
                        : <Qty p={p} price={price.amount} T={T} blocked={!isOpen} onBlocked={() => setClosed(true)} />}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
            </div>}
          </section>
        )}

        {(!isMesa || !menuCat || menuCat === 'Helados') && <>
        {isMesa && otherGroups.length > 0 && builders.length > 0 && <h2 className="px-5 mt-2 font-black text-lg" style={{ color: T.text }}>Helados</h2>}
        {builders.map((p: any) => (
          <Builder key={p.id} product={p} T={T} flavors={flavorsOf(p, fetchedExtras)} isOpen={isOpen} isMockup={isMockup} onAddToCart={onAddToCart} onClosed={() => setClosed(true)} />
        ))}
        </>}


        {pick && (
          <div className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center">
            <div className="absolute inset-0 bg-black/55" onClick={() => setPick(null)} />
            <div className="relative w-full max-w-md bg-white text-[#2B1B22] rounded-t-[2rem] sm:rounded-[2rem] p-6">
              <h3 className="font-black text-xl leading-tight mb-4">{pick.name}</h3>
              <div className="space-y-2">
                {pick.variations.map((v: any, idx: number) => (
                  <button key={idx} onClick={() => addSized(pick, v, idx)} className="w-full flex items-center justify-between px-4 h-12 rounded-2xl border-2 border-gray-200 font-bold active:scale-[0.98] transition">
                    <span>{v.label}</span><span>{money(Number(v.price))}</span>
                  </button>
                ))}
              </div>
              <button onClick={() => setPick(null)} className="w-full h-11 mt-3 text-sm font-bold text-gray-400">Cancelar</button>
            </div>
          </div>
        )}
      </main>

      {!isMockup && <CartFooter restaurant={restaurant} />}

      {closed && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-black/55" onClick={() => setClosed(false)} />
          <div className="bg-white text-gray-900 w-full max-w-xs p-8 rounded-[2.5rem] shadow-2xl text-center relative">
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-3xl flex items-center justify-center mx-auto mb-4"><Clock size={32} strokeWidth={2.5} /></div>
            <h3 className="text-xl font-black uppercase italic tracking-tighter leading-none">Local Cerrado</h3>
            <p className="text-[10px] text-gray-400 font-bold mt-3 uppercase tracking-widest leading-relaxed">¡Hola! Actualmente estamos fuera de nuestro horario de atención.<br />Podés ver el menú, pero no realizar pedidos.</p>
            <button onClick={() => setClosed(false)} className="mt-6 w-full py-4 bg-gray-900 text-white rounded-2xl font-black uppercase text-[10px] tracking-[0.2em]">Entendido</button>
          </div>
        </div>
      )}
    </div>
  );
}
