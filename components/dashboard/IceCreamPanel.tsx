'use client';

import { useEffect, useMemo, useState } from 'react';
import { IceCream, Plus, Trash2, X, Check, Loader2, Save, Info, ChevronDown, Camera } from 'lucide-react';
import { isIceCreamProduct } from '@/components/templates/ice/iceCream';

// Panel de Productos para plantillas de heladería (Soft Premium / Visual Grid).
// Modelo: un producto "Helado" (sale_type 'peso') cuyas variaciones son los tamaños con
// min_flavors / max_flavors, y los sabores son extras de $0 vinculados por product_extras.
// La categoría del sabor vive en extras.category.

type Size = { label: string; price: number | string; min_flavors: number | string; max_flavors: number | string };

const DEFAULT_SIZES: Size[] = [
  { label: '¼ kg', price: '', min_flavors: 1, max_flavors: 3 },
  { label: '½ kg', price: '', min_flavors: 1, max_flavors: 4 },
  { label: '1 kg', price: '', min_flavors: 1, max_flavors: 5 },
];
const CUP_SIZES: Size[] = [
  { label: '1 bocha', price: '', min_flavors: 1, max_flavors: 1 },
  { label: '2 bochas', price: '', min_flavors: 1, max_flavors: 2 },
  { label: '3 bochas', price: '', min_flavors: 1, max_flavors: 3 },
];
const DEFAULT_CAT = 'Sabores';
const CHANNELS = [
  { v: 'both', label: 'Delivery y en el local' },
  { v: 'delivery', label: 'Solo delivery / retiro' },
  { v: 'mesa', label: 'Solo en el local (mesa)' },
];

interface Props {
  supabase: any;
  restaurantId: string;
  products: any[];
  setProducts: (p: any[]) => void;
  extras: any[];
  setExtras: (e: any[]) => void;
  notify?: (msg: string) => void;
  // Cada vez que cambia, se abre el formulario de "Nuevo armador" (botón de arriba de la página).
  newArmadorSignal?: number;
}

const cardCls = 'bg-white border border-gray-200 rounded-2xl shadow-sm';
const inputCls = 'w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold outline-none focus:border-fresco focus:bg-white transition';

// Un "armador": un producto de helado con tamaños (precio + mín/máx de sabores) y dónde se muestra.
function ArmadorCard({ product, supabase, products, setProducts, notify, onRemove }: any) {
  const [sizes, setSizes] = useState<Size[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    setSizes((product.variations || []).map((v: any) => ({ label: v.label || '', price: v.price ?? '', min_flavors: v.min_flavors ?? 1, max_flavors: v.max_flavors ?? 1 })));
  }, [product.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const setSize = (i: number, patch: Partial<Size>) => setSizes(sizes.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const valid = sizes.length > 0 && sizes.every(s => s.label.trim() && Number(s.price) > 0 && Number(s.max_flavors) >= 1 && Number(s.min_flavors) >= 1 && Number(s.min_flavors) <= Number(s.max_flavors));
  const patchProduct = async (patch: any) => {
    setProducts(products.map((p: any) => (p.id === product.id ? { ...p, ...patch } : p)));
    const { error } = await supabase.from('products').update(patch).eq('id', product.id);
    if (error) notify('Error: ' + error.message);
  };
  const save = async () => {
    if (!valid) return;
    setSaving(true);
    const variations = sizes.map(s => ({ label: s.label.trim(), price: Number(s.price), min_flavors: Math.max(1, Number(s.min_flavors)), max_flavors: Math.max(1, Number(s.max_flavors)) }));
    const price = Math.min(...variations.map(v => v.price));
    const { error } = await supabase.from('products').update({ variations, price }).eq('id', product.id);
    setSaving(false);
    if (error) return notify('Error: ' + error.message);
    setProducts(products.map((p: any) => (p.id === product.id ? { ...p, variations, price } : p)));
  };
  const ask = () => { if (!confirm) { setConfirm(true); setTimeout(() => setConfirm(false), 4000); return; } onRemove(product); };

  return (
    <div className={`${cardCls} p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="flex-1 min-w-[200px]">
          <input defaultValue={product.name} onBlur={e => { const v = e.target.value.trim(); if (v && v !== product.name) patchProduct({ name: v }); }} className="w-full bg-transparent font-extrabold text-gray-900 text-base outline-none focus:underline" aria-label="Nombre del armador" />
          <p className="text-xs text-gray-500 font-medium mt-0.5">Tamaños, precio y cuántos sabores puede elegir el cliente en cada uno.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-gray-400">¿Dónde se vende?</span>
          <select value={product.ice_channel || 'both'} onChange={e => patchProduct({ ice_channel: e.target.value })} className="text-xs font-bold bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 outline-none" aria-label="Dónde se muestra">
            {CHANNELS.map(c => <option key={c.v} value={c.v}>{c.label}</option>)}
          </select>
          <button onClick={save} disabled={!valid || saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-fresco text-white text-sm font-bold disabled:opacity-40 hover:bg-[#17A06D] transition">
            {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />} Guardar
          </button>
        </div>
      </div>
      <div className="hidden sm:grid grid-cols-[1.2fr_1fr_.7fr_.7fr_32px] gap-2 px-1 mb-1 text-[10px] font-black uppercase tracking-widest text-gray-400">
        <span>Tamaño</span><span>Precio</span><span>Mín. sabores</span><span>Máx. sabores</span><span />
      </div>
      <div className="space-y-2">
        {sizes.map((s, i) => (
          <div key={i} className="grid grid-cols-2 sm:grid-cols-[1.2fr_1fr_.7fr_.7fr_32px] gap-2 items-center">
            <input className={`${inputCls} col-span-2 sm:col-span-1`} placeholder="Ej: ½ kg" value={s.label} onChange={e => setSize(i, { label: e.target.value })} />
            <input className={inputCls} type="number" inputMode="numeric" min={0} placeholder="Precio $" value={s.price} onChange={e => setSize(i, { price: e.target.value })} />
            <input className={inputCls} type="number" inputMode="numeric" min={1} placeholder="Mín" value={s.min_flavors} onChange={e => setSize(i, { min_flavors: e.target.value })} />
            <input className={inputCls} type="number" inputMode="numeric" min={1} placeholder="Máx" value={s.max_flavors} onChange={e => setSize(i, { max_flavors: e.target.value })} />
            <button aria-label="Quitar tamaño" disabled={sizes.length === 1} onClick={() => setSizes(sizes.filter((_, j) => j !== i))} className="p-1.5 text-gray-400 hover:text-alert disabled:opacity-30 justify-self-end"><Trash2 size={16} /></button>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between">
        <button onClick={() => setSizes([...sizes, { label: '', price: '', min_flavors: 1, max_flavors: 3 }])} className="inline-flex items-center gap-1.5 text-sm font-bold text-fresco hover:underline"><Plus size={15} /> Agregar tamaño</button>
        <button onClick={ask} className={`text-xs font-bold px-3 py-1.5 rounded-xl transition ${confirm ? 'bg-alert text-white' : 'text-gray-400 hover:text-alert'}`}>{confirm ? '¿Eliminar este armador?' : 'Eliminar'}</button>
      </div>
      {!valid && <p className="mt-3 text-[11px] font-semibold text-amber-600 flex items-center gap-1.5"><Info size={13} /> Cada tamaño necesita nombre, precio y un mínimo menor o igual al máximo.</p>}
      <p className="mt-3 text-[11px] text-gray-400 font-medium">El cliente puede repetir un sabor. Si elige uno solo, se le pide confirmar antes de agregar.</p>
    </div>
  );
}

export default function IceCreamPanel({ supabase, restaurantId, products, setProducts, extras, setExtras, newArmadorSignal = 0 }: Props) {
  // Sin notificaciones flotantes: solo los errores se muestran, en un cartel dentro del panel.
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const notify = (m: string) => setErrorMsg(/error|no se pudo|pesada|ya existe|ya existen/i.test(m) ? m : null);
  const ices = useMemo(() => products.filter(p => p.menu_kind === 'helado' && isIceCreamProduct(p)), [products]);
  const ice = ices[0] || null;
  const iceIds = ices.map(p => p.id).join(',');
  const [creating, setCreating] = useState(false);
  const [newArm, setNewArm] = useState<{ name: string; kind: 'kilo' | 'cup' } | null>(null);
  const [linked, setLinked] = useState<Set<string>>(new Set());
  const [emptyCats, setEmptyCats] = useState<string[]>([]);
  const [newCat, setNewCat] = useState('');
  const [addingIn, setAddingIn] = useState<string | null>(null);
  const [bulk, setBulk] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (!newArmadorSignal) return;
    setOpen(true);
    setNewArm(a => a || { name: '', kind: 'cup' });
    setTimeout(() => document.getElementById('nuevo-armador')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  }, [newArmadorSignal]);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const uploadPhoto = async (id: string, file?: File) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return notify('La imagen es muy pesada. Máximo 5MB.');
    setUploadingId(id);
    try {
      const name = `flavor_${Math.random().toString(36).slice(2)}.${file.name.split('.').pop()}`;
      const { error } = await supabase.storage.from('images').upload(name, file);
      if (error) throw error;
      const { data: { publicUrl } } = supabase.storage.from('images').getPublicUrl(name);
      await patchFlavor(id, { image_url: publicUrl });
    } catch { notify('No se pudo subir la foto'); } finally { setUploadingId(null); }
  };

  // Quita un armador. Si era el último, también se borran los sabores.
  const removeArmador = async (p: any) => {
    setBusy(true);
    const last = ices.length === 1;
    const ids = last ? flavors.map(f => f.id) : [];
    await supabase.from('product_extras').delete().eq('product_id', p.id);
    if (ids.length) await supabase.from('extras').delete().in('id', ids);
    const { error } = await supabase.from('products').delete().eq('id', p.id);
    setBusy(false);
    if (error) return notify('Error: ' + error.message);
    setProducts(products.filter(x => x.id !== p.id));
    if (last) { setExtras(extras.filter(e => !ids.includes(e.id))); setLinked(new Set()); setEmptyCats([]); }
  };

  useEffect(() => {
    if (!ice) return;
    supabase.from('product_extras').select('extra_id').in('product_id', iceIds.split(','))
      .then(({ data }: any) => setLinked(new Set((data || []).map((r: any) => String(r.extra_id)))));
  }, [iceIds, supabase]); // eslint-disable-line react-hooks/exhaustive-deps

  const flavors = extras.filter(e => linked.has(String(e.id)));
  const groups = useMemo(() => {
    const map = new Map<string, any[]>();
    flavors.forEach(f => { const k = f.category || DEFAULT_CAT; map.set(k, [...(map.get(k) || []), f]); });
    emptyCats.forEach(c => { if (!map.has(c)) map.set(c, []); });
    return Array.from(map.entries());
  }, [flavors, emptyCats]);
  const catNames = groups.map(([k]) => k);

  /* ---------- crear el helado ---------- */
  const ensureCategory = async () => {
    const { data: cats } = await supabase.from('categories').select('id,name,menu_kind').eq('restaurant_id', restaurantId);
    const mine = (cats || []).filter((c: any) => c.menu_kind === 'helado');
    const found = mine.find((c: any) => /helado/i.test(c.name)) || mine[0];
    if (found) return found.id as string;
    const { data: nc } = await supabase.from('categories').insert({ restaurant_id: restaurantId, name: 'Helados', sort_order: 1, menu_kind: 'helado' }).select().single();
    return (nc?.id as string) || null;
  };

  // Armador a medida: cualquier nombre (Vasito, Capelina…) y cuantos haga falta.
  // kind solo elige con qué tamaños arranca (¼/½/1 kg o 1/2/3 bochas); después se editan libremente.
  const createArmador = async (kind: 'kilo' | 'cup', customName?: string) => {
    setCreating(true);
    try {
      const categoryId = await ensureCategory();
      const sizes = kind === 'kilo' ? DEFAULT_SIZES : CUP_SIZES;
      const { data, error } = await supabase.from('products').insert({
        restaurant_id: restaurantId,
        name: customName?.trim() || (kind === 'kilo' ? 'Helado' : 'Cucurucho'),
        description: kind === 'kilo' ? 'Elegí el tamaño y tus sabores favoritos.' : 'Elegí cuántas bochas y tus sabores.',
        price: 0, sale_type: 'peso', category_id: categoryId, menu_kind: 'helado', ice_channel: 'both',
        variations: sizes.map(s => ({ ...s, price: 0 })),
      }).select().single();
      if (error) throw error;
      // Los sabores ya cargados quedan disponibles también en el nuevo armador.
      const ids = Array.from(linked);
      if (ids.length) await supabase.from('product_extras').insert(ids.map(extra_id => ({ product_id: data.id, extra_id })));
      setProducts([data, ...products]);
      setNewArm(null);
    } catch (e: any) { notify('Error: ' + e.message); } finally { setCreating(false); }
  };

  /* ---------- sabores ---------- */
  const addFlavors = async (cat: string) => {
    if (!ice) return;
    const names = Array.from(new Set(bulk.split('\n').map(s => s.trim()).filter(Boolean)));
    const existing = new Set(flavors.map(f => f.name.toLowerCase()));
    const fresh = names.filter(n => !existing.has(n.toLowerCase()));
    if (!fresh.length) { setBulk(''); setAddingIn(null); return notify('Esos sabores ya existen'); }
    setBusy(true);
    const { data, error } = await supabase.from('extras')
      .insert(fresh.map(name => ({ restaurant_id: restaurantId, name, price: 0, is_available: true, category: cat })))
      .select();
    if (error || !data) { setBusy(false); return notify('Error: ' + (error?.message || 'no se pudo guardar')); }
    const { error: e2 } = await supabase.from('product_extras').insert(data.flatMap((x: any) => ices.map(p => ({ product_id: p.id, extra_id: x.id }))));
    setBusy(false);
    if (e2) return notify('Error al vincular: ' + e2.message);
    setExtras([...extras, ...data]);
    setLinked(new Set([...Array.from(linked), ...data.map((x: any) => String(x.id))]));
    setEmptyCats(emptyCats.filter(c => c !== cat));
    setBulk(''); setAddingIn(null);
    notify(`${data.length} sabor${data.length > 1 ? 'es' : ''} agregado${data.length > 1 ? 's' : ''}`);
  };

  const patchFlavor = async (id: string, patch: any) => {
    setExtras(extras.map(e => (e.id === id ? { ...e, ...patch } : e)));
    const { error } = await supabase.from('extras').update(patch).eq('id', id);
    if (error) notify('Error: ' + error.message);
  };
  const removeFlavor = async (id: string) => {
    await supabase.from('product_extras').delete().eq('extra_id', id);
    const { error } = await supabase.from('extras').delete().eq('id', id);
    if (error) return notify('Error: ' + error.message);
    setExtras(extras.filter(e => e.id !== id));
    const n = new Set(linked); n.delete(String(id)); setLinked(n);
  };
  const renameCat = async (from: string, to: string) => {
    const name = to.trim();
    if (!name || name === from) return;
    if (catNames.includes(name)) return notify('Ya existe una categoría con ese nombre');
    const ids = flavors.filter(f => (f.category || DEFAULT_CAT) === from).map(f => f.id);
    if (ids.length) {
      const { error } = await supabase.from('extras').update({ category: name }).in('id', ids);
      if (error) return notify('Error: ' + error.message);
      setExtras(extras.map(e => (ids.includes(e.id) ? { ...e, category: name } : e)));
    }
    setEmptyCats(emptyCats.map(c => (c === from ? name : c)));
  };
  const addCat = () => {
    const n = newCat.trim();
    if (!n) return;
    if (catNames.includes(n)) return notify('Ya existe esa categoría');
    setEmptyCats([...emptyCats, n]); setNewCat(''); setAddingIn(n); setBulk('');
  };

  /* ---------- UI ---------- */
  const card = 'bg-white border border-gray-200 rounded-2xl shadow-sm';
  const input = 'w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold outline-none focus:border-fresco focus:bg-white transition';

  const errorBanner = errorMsg ? (

        <div role="alert" className="flex items-start gap-2 px-4 py-3 rounded-2xl bg-red-50 border border-red-100 text-xs font-semibold text-red-700">
          <span className="flex-1">{errorMsg}</span>
          <button aria-label="Cerrar" onClick={() => setErrorMsg(null)} className="shrink-0 text-red-400 hover:text-red-600"><X size={14} /></button>
        </div>
  ) : null;

  const newArmForm = newArm ? (
    <div id="nuevo-armador" className={`${card} p-5 space-y-3 ring-2 ring-[#B8E8D4]`}>
      <h3 className="font-extrabold text-gray-900">Nuevo armador</h3>
      <input autoFocus className={input} placeholder="Nombre (ej: Vasito, Capelina)" value={newArm.name} onChange={e => setNewArm({ ...newArm, name: e.target.value })} onKeyDown={e => e.key === 'Enter' && newArm.name.trim() && createArmador(newArm.kind, newArm.name)} />
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">Arranca con tamaños</p>
        <div className="flex flex-wrap gap-2">
          {([['cup', 'Por bochas (1, 2, 3)'], ['kilo', 'Por peso (¼, ½, 1 kg)']] as const).map(([k, label]) => (
            <button key={k} onClick={() => setNewArm({ ...newArm, kind: k })} className={`px-3 py-2 rounded-xl text-sm font-bold border transition ${newArm.kind === k ? 'bg-[#E8F7F1] text-[#17A06D] border-[#B8E8D4]' : 'bg-gray-50 text-gray-500 border-gray-200'}`}>{label}</button>
          ))}
        </div>
        <p className="text-[11px] text-gray-400 font-medium mt-2">Después podés cambiar los tamaños, precios y sabores por tamaño como en los demás.</p>
      </div>
      <div className="flex items-center gap-2">
        <button onClick={() => createArmador(newArm.kind, newArm.name)} disabled={!newArm.name.trim() || creating} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-fresco text-white text-sm font-bold disabled:opacity-40">
          {creating ? <Loader2 className="animate-spin" size={16} /> : <Plus size={16} />} Crear
        </button>
        <button onClick={() => setNewArm(null)} className="px-4 py-2 rounded-xl text-sm font-bold text-gray-500 hover:bg-gray-100">Cancelar</button>
      </div>
    </div>
  ) : null;

  if (!ice) {
    return (
      <div className="space-y-4">
      {errorBanner}
      {newArmForm}
      <div className={`${card} p-8 text-center`}>
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#E8F7F1] text-fresco flex items-center justify-center mb-4"><IceCream size={28} /></div>
        <h2 className="text-xl font-extrabold text-gray-900">Armá tu helado por kilo</h2>
        <p className="text-sm text-gray-500 font-medium mt-2 max-w-md mx-auto">
          Definí los tamaños (¼, ½, 1 kg), cuántos sabores puede elegir el cliente en cada uno, y cargá tus sabores por categoría.
        </p>
        <button onClick={() => createArmador('kilo')} disabled={creating} className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-fresco text-white font-bold hover:bg-[#17A06D] transition disabled:opacity-60">
          {creating ? <Loader2 className="animate-spin" size={18} /> : <Plus size={18} />} Crear mi helado
        </button>
      </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {errorBanner}
      {newArmForm}
      <button onClick={() => setOpen(!open)} className="w-full flex items-center justify-between px-1">
        <span className="flex items-center gap-2 text-lg font-extrabold text-gray-900">
          <span className="p-2 bg-[#E8F7F1] text-fresco rounded-lg"><IceCream size={18} /></span> Helado
        </span>
        <ChevronDown size={18} className={`text-gray-400 transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (<>
        {ices.map(p => (
          <ArmadorCard key={p.id} product={p} supabase={supabase} products={products} setProducts={setProducts} notify={notify} onRemove={removeArmador} />
        ))}


        {/* SABORES */}
        <div className={`${card} p-5`}>
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="font-extrabold text-gray-900">Sabores <span className="text-gray-400 font-bold">· {flavors.length}</span></h3>
              <p className="text-xs text-gray-500 font-medium mt-0.5">Creá categorías (cremas, chocolates, frutales…) y cargá los sabores de cada una.</p>
            </div>
            <div className="flex items-center gap-2">
              <input className={`${input} w-44`} placeholder="Nueva categoría" value={newCat} onChange={e => setNewCat(e.target.value)} onKeyDown={e => e.key === 'Enter' && addCat()} />
              <button onClick={addCat} disabled={!newCat.trim()} className="px-3 py-2 rounded-xl bg-gray-900 text-white text-sm font-bold disabled:opacity-40">Crear</button>
            </div>
          </div>

          {groups.length === 0 && (
            <div className="border-2 border-dashed border-gray-200 rounded-2xl p-8 text-center">
              <p className="text-sm text-gray-500 font-medium mb-3">Todavía no cargaste sabores.</p>
              <button onClick={() => { setAddingIn(DEFAULT_CAT); setBulk(''); setEmptyCats([DEFAULT_CAT]); }} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-fresco text-white text-sm font-bold"><Plus size={16} /> Agregar sabores</button>
            </div>
          )}

          <div className="space-y-4">
            {groups.map(([cat, list]) => (
              <div key={cat} className="border border-gray-100 rounded-2xl bg-gray-50/60">
                <div className="flex items-center gap-2 px-4 py-3">
                  <input defaultValue={cat} key={cat} onBlur={e => renameCat(cat, e.target.value)} className="flex-1 min-w-0 bg-transparent font-extrabold text-sm text-gray-900 outline-none focus:underline" aria-label="Nombre de la categoría" />
                  <span className="text-[11px] font-bold text-gray-400">{list.length}</span>
                  <button onClick={() => { setAddingIn(addingIn === cat ? null : cat); setBulk(''); }} className="inline-flex items-center gap-1 text-xs font-bold text-fresco hover:underline"><Plus size={14} /> Sabores</button>
                  {list.length === 0 && <button aria-label="Quitar categoría" onClick={() => setEmptyCats(emptyCats.filter(c => c !== cat))} className="p-1 text-gray-400 hover:text-alert"><X size={15} /></button>}
                </div>

                {addingIn === cat && (
                  <div className="px-4 pb-3">
                    <textarea autoFocus value={bulk} onChange={e => setBulk(e.target.value)} rows={4} placeholder={'Un sabor por línea\nDulce de leche\nChocolate amargo\nFrutilla a la crema'} className={`${input} font-medium resize-y`} />
                    <div className="mt-2 flex items-center gap-2">
                      <button onClick={() => addFlavors(cat)} disabled={busy || !bulk.trim()} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-fresco text-white text-sm font-bold disabled:opacity-40">
                        {busy ? <Loader2 className="animate-spin" size={15} /> : <Check size={15} />} Agregar
                      </button>
                      <button onClick={() => { setAddingIn(null); setBulk(''); }} className="px-3 py-2 text-sm font-bold text-gray-500">Cancelar</button>
                    </div>
                  </div>
                )}

                {list.length > 0 && (
                  <ul className="divide-y divide-gray-100 border-t border-gray-100">
                    {list.map(f => {
                      const on = f.is_available !== false;
                      return (
                        <li key={f.id} className="flex items-center gap-2 px-4 py-2">
                          <label className="relative shrink-0 w-9 h-9 rounded-full overflow-hidden border border-dashed border-gray-300 bg-white flex items-center justify-center text-gray-300 hover:text-fresco hover:border-fresco cursor-pointer transition" title="Foto opcional">
                            {uploadingId === f.id ? <Loader2 className="animate-spin" size={14} /> : f.image_url ? <img src={f.image_url} alt="" className="w-full h-full object-cover" /> : <Camera size={15} />}
                            <input type="file" accept="image/*" className="hidden" onChange={e => { uploadPhoto(f.id, e.target.files?.[0]); e.target.value = ''; }} />
                          </label>
                          {f.image_url && <button aria-label="Quitar foto" onClick={() => patchFlavor(f.id, { image_url: null })} className="-ml-1 text-gray-300 hover:text-alert"><X size={13} /></button>}
                          <input defaultValue={f.name} onBlur={e => { const v = e.target.value.trim(); if (v && v !== f.name) patchFlavor(f.id, { name: v }); }} className={`flex-1 min-w-0 bg-transparent text-sm font-semibold outline-none focus:underline ${on ? 'text-gray-800' : 'text-gray-400 line-through'}`} aria-label="Nombre del sabor" />
                          <select value={cat} onChange={e => patchFlavor(f.id, { category: e.target.value })} className="hidden sm:block max-w-[130px] text-xs font-semibold bg-white border border-gray-200 rounded-lg px-2 py-1 outline-none" aria-label="Categoría del sabor">
                            {catNames.map(c => <option key={c} value={c}>{c}</option>)}
                          </select>
                          <button onClick={() => patchFlavor(f.id, { is_available: !on })} className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wide border transition ${on ? 'bg-[#E8F7F1] text-[#17A06D] border-[#B8E8D4]' : 'bg-gray-100 text-gray-400 border-gray-200'}`}>
                            {on ? 'Hay' : 'Se terminó'}
                          </button>
                          <button aria-label="Eliminar sabor" onClick={() => removeFlavor(f.id)} className="p-1 text-gray-300 hover:text-alert"><Trash2 size={15} /></button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      </>)}
    </div>
  );
}
