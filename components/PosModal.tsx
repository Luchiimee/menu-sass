'use client';

// Punto de venta de mostrador (Caja → Venta), estilo caja de comida rápida: se tocan los productos del menú,
// se arma el ticket, se elige cómo paga (con vuelto si es en efectivo) y se guarda como pedido "mostrador"
// con sus productos. Así suma en la Caja y aparece en Rentabilidad con su costo (lib/posCart.ts).
import { useEffect, useMemo, useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { Loader2, Minus, Plus, Search, X, Pencil, Printer, CheckCircle2 } from 'lucide-react';
import { addLine, changeQty, ticketTotal, changeDue, quickPayAmounts, toOrderItems, unitPrice, type PosLine, type PosExtra } from '@/lib/posCart';

// Heladería: cada tamaño (¼, ½, 1 kg) trae min_flavors / max_flavors (components/templates/ice/iceCream.ts)
type Variation = { label?: string; price?: number | string; min_flavors?: number | string; max_flavors?: number | string };
type Product = { id: string; name: string; price: number | string | null; category_id: string | null; variations: Variation[] | null; is_available: boolean | null; image_url: string | null; menu_kind: string | null };
type Category = { id: string; name: string; sort_order: number | null; menu_kind: string | null };
// Carta de heladería y carta de gastronomía conviven en la base: se vende solo la de la plantilla activa (igual que lib/publicMenu.ts)
const ICE_TEMPLATES = ['icecream-v1', 'icecream-grid'];
// Adicionales del menú (Mis Productos → Adicionales) y a qué productos están asignados
type Extra = { id: string; name: string; price: number | string; is_available: boolean | null; category: string | null; product_extras: { product_id: string }[] | null };
// Producto ya elegido (con su variación, si tiene) esperando que se marquen los adicionales
// flavors: es un tamaño de helado y se eligen sabores (de min a max) en vez de adicionales
type PendingItem = { productId: string; id: string; name: string; price: number; flavors?: { min: number; max: number } };

// Para la comanda: se guarda en orders.notes y se imprime en el ticket
export const POS_SERVE = [
  { v: 'Para comer acá', l: 'Para comer acá' },
  { v: 'Para llevar', l: 'Para llevar' },
];

const METHODS = [
  { v: 'efectivo', l: 'Efectivo' },
  { v: 'transferencia', l: 'Transferencia' },
  { v: 'tarjeta', l: 'Tarjeta' },
  { v: 'mercadopago', l: 'Mercado Pago' },
];
const fp = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`;
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export default function PosModal({ restaurantId, shiftId, onClose, onSaved, onPrint }: {
  restaurantId: string;
  shiftId: string | null;
  onClose: () => void;
  onSaved: (order: Record<string, unknown>) => void;
  // Si viene, después de cobrar se ofrece "Imprimir comanda" (Pedidos)
  onPrint?: (order: Record<string, unknown>) => void;
}) {
  const supabase = useMemo(() => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!), []);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [cat, setCat] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [lines, setLines] = useState<PosLine[]>([]);
  const [method, setMethod] = useState('efectivo');
  const [paidWith, setPaidWith] = useState('');
  const [customer, setCustomer] = useState('');
  const [extras, setExtras] = useState<Extra[]>([]);
  const [serve, setServe] = useState(POS_SERVE[0].v);
  const [pickVariations, setPickVariations] = useState<Product | null>(null);
  const [pending, setPending] = useState<PendingItem | null>(null);
  const [pendingQty, setPendingQty] = useState<Record<string, number>>({});
  const [done, setDone] = useState<Record<string, unknown> | null>(null);
  const [manual, setManual] = useState<{ name: string; price: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [{ data: prods }, { data: cats }, { data: exs }, { data: rest }] = await Promise.all([
        supabase.from('products').select('id, name, price, category_id, variations, is_available, image_url, menu_kind').eq('restaurant_id', restaurantId).order('name'),
        supabase.from('categories').select('id, name, sort_order, menu_kind').eq('restaurant_id', restaurantId).order('sort_order', { ascending: true }),
        supabase.from('extras').select('id, name, price, is_available, category, product_extras (product_id)').eq('restaurant_id', restaurantId).order('name'),
        supabase.from('restaurants').select('template_id').eq('id', restaurantId).maybeSingle(),
      ]);
      const isIce = ICE_TEMPLATES.includes(String(rest?.template_id ?? ''));
      // Adicionales y sabores de heladería (los sabores tienen categoría y solo se ofrecen al elegir el tamaño del helado)
      setExtras(((exs ?? []) as Extra[]).filter((e) => e.is_available !== false));
      setProducts(((prods ?? []) as Product[]).filter((p) => p.is_available !== false && (p.menu_kind === 'helado') === isIce));
      setCategories(((cats ?? []) as Category[]).filter((c) => (c.menu_kind === 'helado') === isIce));
    })();
  }, [supabase, restaurantId]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (products ?? []).filter((p) => (cat === 'all' || p.category_id === cat) && (!q || p.name.toLowerCase().includes(q)));
  }, [products, cat, search]);
  const usedCats = useMemo(() => categories.filter((c) => (products ?? []).some((p) => p.category_id === c.id)), [categories, products]);

  const total = ticketTotal(lines);
  const paid = paidWith.trim() === '' ? null : num(paidWith.replace(',', '.'));
  const vuelto = method === 'efectivo' ? changeDue(total, paid) : null;
  const canConfirm = lines.length > 0 && total > 0 && !saving && (method !== 'efectivo' || vuelto == null || vuelto >= 0);

  const variationsOf = (p: Product) => (Array.isArray(p.variations) ? p.variations : []).filter((v) => num(v?.price) > 0);
  const linkedTo = (productId: string) => extras.filter((e) => (e.product_extras ?? []).some((pe) => pe.product_id === productId));
  // Adicionales: los vinculados sin categoría. Sabores de helado: todos los vinculados al helado (como el menú).
  const optionsFor = (item: Pick<PendingItem, 'productId' | 'flavors'>) =>
    item.flavors ? linkedTo(item.productId) : linkedTo(item.productId).filter((e) => !e.category);
  const pickedTotal = Object.values(pendingQty).reduce((a, b) => a + b, 0);
  // Con adicionales (o sabores) se abre la ventana para marcarlos; si no, va directo al ticket
  function addItem(item: PendingItem) {
    if (optionsFor(item).length > 0) { setPending(item); setPendingQty({}); return; }
    setLines((l) => addLine(l, item.id, item.name, item.price));
  }
  function confirmPending() {
    if (!pending) return;
    if (pending.flavors && pickedTotal < pending.flavors.min) return;
    const chosen: PosExtra[] = optionsFor(pending)
      .map((e) => ({ id: e.id, name: e.name, price: num(e.price), quantity: pendingQty[e.id] ?? 0 }))
      .filter((e) => e.quantity > 0);
    setLines((l) => addLine(l, pending.id, pending.name, pending.price, chosen));
    setPending(null);
  }
  function tapProduct(p: Product) {
    const vars = variationsOf(p);
    if (vars.length > 0) { setPickVariations(p); return; }
    addItem({ productId: p.id, id: p.id, name: p.name, price: num(p.price) });
  }
  function resetSale() {
    setLines([]); setPaidWith(''); setCustomer(''); setMethod('efectivo'); setServe(POS_SERVE[0].v); setDone(null); setError(null);
  }

  async function confirm() {
    if (!canConfirm) return;
    setSaving(true); setError(null);
    const { data, error: err } = await supabase.from('orders').insert({
      restaurant_id: restaurantId,
      total,
      order_type: 'mostrador',
      customer_name: customer.trim() || 'Mostrador',
      payment_method: method,
      status: 'completado',
      items: toOrderItems(lines),
      notes: serve,
      shift_id: shiftId,
    }).select().single();
    setSaving(false);
    if (err || !data) { setError('No se pudo guardar la venta. Revisá la conexión.'); return; }
    setDone(data as Record<string, unknown>);
    onSaved(data as Record<string, unknown>);
  }

  return (
    <div className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-sm flex items-stretch md:items-center justify-center md:p-4">
      <div className="bg-white w-full max-w-6xl md:rounded-[28px] shadow-2xl flex flex-col md:flex-row overflow-hidden md:h-[90vh]">
        {/* PRODUCTOS */}
        <div className="flex-1 flex flex-col min-h-0 border-b md:border-b-0 md:border-r border-gray-100">
          <div className="p-4 flex items-center gap-3 border-b border-gray-100">
            <h2 className="text-lg font-black shrink-0">Nueva venta</h2>
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar producto" className="w-full pl-8 pr-3 py-2 bg-gray-50 rounded-xl text-sm outline-none focus:ring-2 ring-fresco/30" />
            </div>
            <button onClick={onClose} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200 md:hidden"><X size={18} /></button>
          </div>
          <div className="px-4 py-3 flex gap-2 overflow-x-auto scrollbar-hide border-b border-gray-50">
            {[{ id: 'all', name: 'Todo' }, ...usedCats].map((c) => (
              <button key={c.id} onClick={() => setCat(c.id)} className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border ${cat === c.id ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200'}`}>{c.name}</button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto p-4 max-h-[45vh] md:max-h-none">
            {products == null ? (
              <div className="flex justify-center py-12"><Loader2 className="animate-spin text-gray-400" /></div>
            ) : visible.length === 0 ? (
              <p className="text-center text-sm text-gray-400 py-12">{(products ?? []).length === 0 ? 'Todavía no cargaste productos.' : 'No hay productos con ese nombre.'}</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {visible.map((p) => {
                  const vars = variationsOf(p);
                  const priceLabel = vars.length > 0 ? `desde ${fp(Math.min(...vars.map((v) => num(v.price))))}` : fp(num(p.price));
                  return (
                    <button key={p.id} onClick={() => tapProduct(p)} className="text-left p-3 rounded-2xl border border-gray-100 bg-white hover:border-fresco hover:bg-[#F0FAF6] active:scale-95 transition-all min-h-[76px] flex flex-col justify-between">
                      <span className="text-sm font-bold text-gray-900 leading-tight line-clamp-2">{p.name}</span>
                      <span className="text-xs font-black text-fresco mt-1">{priceLabel}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <button onClick={() => setManual({ name: '', price: '' })} className="m-4 mt-0 py-2.5 rounded-xl border border-dashed border-gray-300 text-xs font-bold text-gray-500 flex items-center justify-center gap-2 hover:bg-gray-50">
            <Pencil size={13} /> Monto libre (algo que no está en el menú)
          </button>
        </div>

        {/* TICKET Y COBRO */}
        <div className="w-full md:w-[380px] flex flex-col min-h-0 bg-gray-50/60">
          <div className="p-4 flex items-center justify-between border-b border-gray-100">
            <h3 className="text-sm font-black uppercase tracking-widest text-gray-500">Ticket</h3>
            <button onClick={onClose} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200 hidden md:block"><X size={18} /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-2 max-h-[25vh] md:max-h-none">
            {lines.length === 0 && <p className="text-center text-xs text-gray-400 py-8">Tocá los productos para sumarlos.</p>}
            {lines.map((l) => (
              <div key={l.key} className="bg-white rounded-xl p-2.5 flex items-center gap-2 border border-gray-100">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-gray-900 truncate">{l.name}</p>
                  {(l.extras ?? []).map((e) => (
                    <p key={e.id} className="text-[11px] text-gray-500 truncate">+ {e.quantity} {e.name}</p>
                  ))}
                  <p className="text-[11px] text-gray-400">{fp(unitPrice(l))} c/u</p>
                </div>
                <button onClick={() => setLines((x) => changeQty(x, l.key, -1))} className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center"><Minus size={14} /></button>
                <span className="w-6 text-center font-black">{l.quantity}</span>
                <button onClick={() => setLines((x) => changeQty(x, l.key, 1))} className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center"><Plus size={14} /></button>
                <span className="w-20 text-right text-sm font-black">{fp(unitPrice(l) * l.quantity)}</span>
              </div>
            ))}
          </div>
          <div className="p-4 space-y-3 border-t border-gray-100 bg-white">
            <div className="flex justify-between items-baseline">
              <span className="text-xs font-black uppercase text-gray-500">Total</span>
              <span className="text-3xl font-black text-gray-900">{fp(total)}</span>
            </div>
            <div className="grid grid-cols-2 gap-1 p-1 bg-gray-100 rounded-xl">
              {POS_SERVE.map((o) => (
                <button key={o.v} onClick={() => setServe(o.v)} className={`py-2 rounded-lg font-bold text-xs ${serve === o.v ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'}`}>{o.l}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {METHODS.map((m) => (
                <button key={m.v} onClick={() => setMethod(m.v)} className={`py-2.5 rounded-xl border-2 font-bold text-xs ${method === m.v ? 'border-fresco bg-[#F0FAF6] text-gray-900' : 'border-gray-100 text-gray-500'}`}>{m.l}</button>
              ))}
            </div>
            {method === 'efectivo' && total > 0 && (
              <div className="space-y-2">
                <div className="flex gap-1.5 flex-wrap">
                  {quickPayAmounts(total).map((n) => (
                    <button key={n} onClick={() => setPaidWith(String(n))} className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${paid === n ? 'bg-gray-900 text-white border-gray-900' : 'bg-white border-gray-200 text-gray-600'}`}>{n === total ? 'Justo' : fp(n)}</button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">Paga con $</span>
                    <input type="number" inputMode="decimal" min={0} value={paidWith} onChange={(e) => setPaidWith(e.target.value)} className="w-full pl-[78px] pr-3 py-2.5 bg-gray-50 rounded-xl font-bold outline-none" />
                  </div>
                  {vuelto != null && (
                    <span className={`text-sm font-black shrink-0 ${vuelto < 0 ? 'text-alert' : 'text-green-600'}`}>{vuelto < 0 ? `Faltan ${fp(-vuelto)}` : `Vuelto ${fp(vuelto)}`}</span>
                  )}
                </div>
              </div>
            )}
            <input value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Nombre o número (opcional)" className="w-full px-3 py-2.5 bg-gray-50 rounded-xl text-sm outline-none" />
            {!shiftId && <p className="text-[11px] font-bold text-amber-600">No hay un turno de caja abierto: la venta se guarda igual, pero no entra en ninguna caja.</p>}
            {error && <p className="text-[11px] font-bold text-alert">{error}</p>}
            <button onClick={confirm} disabled={!canConfirm} className="w-full bg-fresco text-white py-4 rounded-2xl font-black text-lg shadow-lg disabled:opacity-40 active:scale-95 transition-all">
              {saving ? <Loader2 className="animate-spin mx-auto" /> : `Cobrar ${total > 0 ? fp(total) : ''}`}
            </button>
          </div>
        </div>
      </div>

      {/* Elegir variación (ej. 1/4 kg, 1/2 kg) */}
      {pickVariations && (
        <div className="fixed inset-0 z-[210] bg-black/40 flex items-center justify-center p-4" onClick={() => setPickVariations(null)}>
          <div className="bg-white rounded-3xl p-5 w-full max-w-xs space-y-2" onClick={(e) => e.stopPropagation()}>
            <p className="font-black text-gray-900 mb-1">{pickVariations.name}</p>
            {variationsOf(pickVariations).map((v, i) => {
              const idx = (pickVariations.variations ?? []).indexOf(v);
              return (
                <button key={i} onClick={() => { const maxF = Math.floor(num(v.max_flavors));
                  const flavors = maxF > 0 ? { max: maxF, min: Math.min(maxF, Math.max(1, Math.floor(num(v.min_flavors)) || 1)) } : undefined;
                  addItem({ productId: pickVariations.id, id: `${pickVariations.id}-${idx}`, name: `${pickVariations.name} (${String(v.label ?? '').trim()})`, price: num(v.price), flavors }); setPickVariations(null); }}
                  className="w-full flex justify-between items-center p-3 rounded-xl border border-gray-100 hover:border-fresco hover:bg-[#F0FAF6]">
                  <span className="font-bold text-sm">{String(v.label ?? '').trim() || `Opción ${idx + 1}`}</span>
                  <span className="font-black text-sm text-fresco">{fp(num(v.price))}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Adicionales del producto (mismos que en el menú público) */}
      {pending && (
        <div className="fixed inset-0 z-[210] bg-black/40 flex items-center justify-center p-4" onClick={() => setPending(null)}>
          <div className={`bg-white rounded-3xl p-5 w-full space-y-3 ${pending.flavors ? 'max-w-2xl' : 'max-w-sm'}`} onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-baseline gap-3">
              <p className="font-black text-gray-900">{pending.name}</p>
              <span className="font-black text-sm text-fresco shrink-0">{fp(pending.price)}</span>
            </div>
            <p className="text-[11px] font-black uppercase tracking-widest text-gray-400">
              {pending.flavors ? `Sabores · ${pickedTotal} de ${pending.flavors.max}${pending.flavors.min > 1 ? ` (mínimo ${pending.flavors.min})` : ''}` : 'Adicionales'}
            </p>
            {pending.flavors ? (
              /* Sabores en cuadrícula, agrupados como en el menú: un toque suma uno, el − saca */
              <div className="max-h-[55vh] overflow-y-auto space-y-3 pr-1">
                {Object.entries(optionsFor(pending).reduce((g: Record<string, Extra[]>, e) => {
                  const k = (e.category || '').trim() || 'Sabores';
                  (g[k] ||= []).push(e);
                  return g;
                }, {})).map(([group, list]) => (
                  <div key={group}>
                    <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5">{group}</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                      {list.map((e) => {
                        const q = pendingQty[e.id] ?? 0;
                        const full = pickedTotal >= (pending.flavors?.max ?? 0);
                        return (
                          <div key={e.id} className="relative">
                            <button
                              onClick={() => !full && setPendingQty((m) => ({ ...m, [e.id]: Math.min(20, q + 1) }))}
                              disabled={full && q === 0}
                              className={`w-full min-h-[64px] p-2.5 rounded-2xl border-2 text-left text-sm font-bold leading-tight transition-all active:scale-95 disabled:opacity-35 ${q > 0 ? 'border-fresco bg-[#F0FAF6] text-gray-900' : 'border-gray-100 bg-white text-gray-700 hover:border-gray-300'}`}
                            >
                              {e.name}
                            </button>
                            {q > 0 && (
                              <>
                                <span className="absolute top-1.5 right-1.5 min-w-[22px] h-[22px] px-1 rounded-full bg-fresco text-white text-xs font-black flex items-center justify-center pointer-events-none">{q}</span>
                                <button onClick={() => setPendingQty((m) => ({ ...m, [e.id]: Math.max(0, q - 1) }))} aria-label={`Sacar ${e.name}`} className="absolute bottom-1.5 right-1.5 w-7 h-7 rounded-lg bg-white border border-gray-200 flex items-center justify-center shadow-sm"><Minus size={13} /></button>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
            <div className="space-y-2 max-h-[45vh] overflow-y-auto">
              {optionsFor(pending).map((e) => {
                const q = pendingQty[e.id] ?? 0;
                const full = !!pending.flavors && pickedTotal >= pending.flavors.max;
                return (
                  <div key={e.id} className={`flex items-center gap-2 p-2.5 rounded-xl border ${q > 0 ? 'border-fresco bg-[#F0FAF6]' : 'border-gray-100'}`}>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-gray-900 truncate">{e.name}</p>
                      {num(e.price) > 0 && <p className="text-[11px] font-bold text-gray-400">+{fp(num(e.price))}</p>}
                    </div>
                    <button onClick={() => setPendingQty((m) => ({ ...m, [e.id]: Math.max(0, q - 1) }))} disabled={q === 0} className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center disabled:opacity-30"><Minus size={14} /></button>
                    <span className="w-5 text-center font-black">{q}</span>
                    <button onClick={() => !full && setPendingQty((m) => ({ ...m, [e.id]: Math.min(20, q + 1) }))} disabled={full} className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center disabled:opacity-30"><Plus size={14} /></button>
                  </div>
                );
              })}
            </div>
            )}
            <button onClick={confirmPending} disabled={!!pending.flavors && pickedTotal < pending.flavors.min} className="w-full bg-gray-900 text-white py-3 rounded-xl font-bold disabled:opacity-40">
              {pending.flavors && pickedTotal < pending.flavors.min
                ? `Elegí ${pending.flavors.min - pickedTotal} ${pending.flavors.min - pickedTotal === 1 ? 'sabor' : 'sabores'} más`
                : `Agregar ${fp(pending.price + optionsFor(pending).reduce((s, e) => s + num(e.price) * (pendingQty[e.id] ?? 0), 0))}`}
            </button>
          </div>
        </div>
      )}

      {/* Venta cobrada: imprimir la comanda o seguir vendiendo */}
      {done && (
        <div className="fixed inset-0 z-[220] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 w-full max-w-xs text-center space-y-3">
            <CheckCircle2 size={44} className="mx-auto text-fresco" />
            <p className="font-black text-lg text-gray-900">Venta cobrada</p>
            <p className="text-sm text-gray-500">{fp(num(done.total))} · {String(done.notes ?? '')}</p>
            {onPrint && (
              <button onClick={() => onPrint(done)} className="w-full bg-gray-900 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2"><Printer size={16} /> Imprimir comanda</button>
            )}
            <button onClick={resetSale} className="w-full bg-fresco text-white py-3 rounded-xl font-bold">Nueva venta</button>
            <button onClick={onClose} className="w-full py-2 text-sm font-bold text-gray-500">Cerrar</button>
          </div>
        </div>
      )}

      {/* Monto libre */}
      {manual && (
        <div className="fixed inset-0 z-[210] bg-black/40 flex items-center justify-center p-4" onClick={() => setManual(null)}>
          <div className="bg-white rounded-3xl p-5 w-full max-w-xs space-y-3" onClick={(e) => e.stopPropagation()}>
            <p className="font-black text-gray-900">Monto libre</p>
            <input value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} placeholder="Concepto (ej. Varios)" className="w-full p-3 bg-gray-50 rounded-xl font-bold outline-none" />
            <input type="number" inputMode="decimal" value={manual.price} onChange={(e) => setManual({ ...manual, price: e.target.value })} placeholder="Monto" className="w-full p-3 bg-gray-50 rounded-xl font-bold outline-none" />
            <button disabled={num(manual.price) <= 0}
              onClick={() => { setLines((l) => addLine(l, `manual-${Date.now()}`, manual.name.trim() || 'Varios', num(manual.price))); setManual(null); }}
              className="w-full bg-gray-900 text-white py-3 rounded-xl font-bold disabled:opacity-40">Agregar al ticket</button>
          </div>
        </div>
      )}
    </div>
  );
}
