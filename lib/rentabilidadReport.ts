// Reporte de Rentabilidad (Plan Plus): consultas y cuentas en un solo lugar.
// Lo usan la página web (/dashboard/rentabilidad, con el cliente del navegador y RLS) y la app Android
// (/api/app/rentabilidad, con service role y el local del usuario). Así las dos muestran los mismos números.
//
// Reglas (iguales a las de siempre):
//  - Facturación = precio de lista de los ítems de pedidos aceptados CON turno de caja.
//  - Descuentos (cupón + automático) se restan; el envío NO (lo cobra el repartidor), se muestra como dato.
//  - Gastos = gastos de caja de los turnos abiertos en el período.
import type { SupabaseClient } from '@supabase/supabase-js';
import { getCashShiftRange, deliveryCollected } from '@/lib/cashUtils';
import { orderDisplayTotals } from '@/lib/orderTotals';
import { fetchAllPages } from '@/lib/fetchAllPages';

export type RentPeriod = 'today' | 'yesterday' | 'week' | 'month' | 'custom';

export interface RentItemCost {
  product_name: string;
  product_id: string | null;
  quantity: number;
  unit_cost_frozen: number | null;
  unit_price_frozen: number;
}
export interface RentProduct { id: string; name: string; price: number; cost: number | null }

export type RentRaw = {
  items: RentItemCost[];
  products: RentProduct[];
  deliveryCollectedTotal: number;
  periodDiscounts: number;
  periodOrderCount: number;
  periodOrdersWithShiftCount: number;
  totalExpenses: number;
  partialData: boolean;
};

export type RentProductRow = { name: string; qty: number; revenue: number; cost: number; hasCost: boolean };

export const todayAR = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });

// Rango ISO del período. "Hoy" y "Ayer" son días de caja (según la hora de cierre); el resto, días calendario.
export function rentRange(p: RentPeriod, closeHour: string, customStart: string, customEnd: string, today = todayAR()) {
  if (p === 'today') return getCashShiftRange(today, closeHour);
  if (p === 'yesterday') {
    const d = new Date(today + 'T12:00:00');
    d.setDate(d.getDate() - 1);
    return getCashShiftRange(d.toISOString().split('T')[0], closeHour);
  }
  if (p === 'week') {
    const end = new Date(today + 'T23:59:59-03:00').toISOString();
    const s = new Date(today + 'T12:00:00');
    s.setDate(s.getDate() - 6);
    return { start: new Date(s.toISOString().split('T')[0] + 'T00:00:00-03:00').toISOString(), end };
  }
  if (p === 'month') {
    const end = new Date(today + 'T23:59:59-03:00').toISOString();
    const [y, m] = today.split('-').map(Number);
    return { start: new Date(`${y}-${String(m).padStart(2, '0')}-01T00:00:00-03:00`).toISOString(), end };
  }
  return {
    start: new Date(customStart + 'T00:00:00-03:00').toISOString(),
    end: new Date(customEnd + 'T23:59:59-03:00').toISOString(),
  };
}

type PeriodOrder = {
  order_type: string; status: string; total: number | string | null; delivery_cost: number | string | null;
  discount_amount: number | string | null; items: unknown; shift_id: string | null;
};

export async function loadRentabilidad(db: SupabaseClient, restaurantId: string, start: string, end: string): Promise<RentRaw> {
  // Ítems y pedidos se leen paginados (Supabase corta en 1000 filas sin avisar), con orden estable por id
  const itemCostsPage = (ordered: boolean) => (from: number, to: number) => {
    const q = db
      .from('order_item_costs')
      .select(`product_name, product_id, quantity, unit_cost_frozen, unit_price_frozen, orders!inner(created_at, status)`)
      .eq('restaurant_id', restaurantId)
      .gte('orders.created_at', start)
      .lte('orders.created_at', end)
      .not('orders.status', 'in', '("pendiente","cancelado")')
      .not('orders.shift_id', 'is', null);
    return (ordered ? q.order('id', { ascending: true }) : q).range(from, to);
  };
  const fetchItemCosts = async () => {
    const res = await fetchAllPages(itemCostsPage(true));
    if (res.error?.code === '42703') {
      console.warn('[rentabilidad] order_item_costs sin columna id: paginando sin orden estable');
      return fetchAllPages(itemCostsPage(false));
    }
    return res;
  };

  const [itemCostsRes, { data: prods }, periodOrdersDetailRes, shiftsRes, periodOrdersRes, periodOrdersWithShiftRes] = await Promise.all([
    fetchItemCosts(),
    db.from('products').select('id, name, price, cost').eq('restaurant_id', restaurantId).order('name', { ascending: true }),
    fetchAllPages((from, to) => db
      .from('orders')
      .select('order_type, status, total, delivery_cost, discount_amount, items, shift_id')
      .eq('restaurant_id', restaurantId)
      .gte('created_at', start)
      .lte('created_at', end)
      .not('status', 'in', '("pendiente","cancelado")')
      .order('id', { ascending: true })
      .range(from, to)),
    db.from('cash_shifts').select('id').eq('restaurant_id', restaurantId).gte('opened_at', start).lt('opened_at', end),
    db.from('orders').select('id', { count: 'exact', head: true })
      .eq('restaurant_id', restaurantId).gte('created_at', start).lte('created_at', end)
      .not('status', 'in', '("pendiente","cancelado")'),
    db.from('orders').select('id', { count: 'exact', head: true })
      .eq('restaurant_id', restaurantId).gte('created_at', start).lte('created_at', end)
      .not('status', 'in', '("pendiente","cancelado")').not('shift_id', 'is', null),
  ]);

  if (itemCostsRes.error) console.error('[rentabilidad] error leyendo order_item_costs:', itemCostsRes.error.message);
  if (periodOrdersDetailRes.error) console.error('[rentabilidad] error leyendo pedidos:', periodOrdersDetailRes.error.message);
  const periodOrders = periodOrdersDetailRes.data as PeriodOrder[];

  let totalExpenses = 0;
  const shiftIds = ((shiftsRes.data ?? []) as { id: string }[]).map((s) => s.id);
  if (shiftIds.length > 0) {
    const { data: expRows } = await db.from('cash_expenses').select('amount').in('shift_id', shiftIds);
    totalExpenses = ((expRows ?? []) as { amount: number | string }[]).reduce((s, e) => s + Number(e.amount), 0);
  }

  return {
    items: ((itemCostsRes.data ?? []) as RentItemCost[]).map((r) => ({
      product_name: r.product_name, product_id: r.product_id, quantity: r.quantity,
      unit_cost_frozen: r.unit_cost_frozen, unit_price_frozen: r.unit_price_frozen,
    })),
    products: (prods ?? []) as RentProduct[],
    // Envíos: los pedidos de envío del período (con o sin turno)
    deliveryCollectedTotal: deliveryCollected(periodOrders).total,
    // Descuentos: solo los pedidos con turno, los mismos que forman la facturación
    periodDiscounts: periodOrders.filter((o) => o.shift_id != null).reduce((acc, o) => acc + (orderDisplayTotals(o)?.descuento ?? 0), 0),
    periodOrderCount: periodOrdersRes.count ?? 0,
    periodOrdersWithShiftCount: periodOrdersWithShiftRes.count ?? 0,
    totalExpenses,
    partialData: itemCostsRes.truncated || periodOrdersDetailRes.truncated,
  };
}

// Agrupa por producto y saca los totales
export function summarizeRentabilidad(items: RentItemCost[]) {
  const map = new Map<string, RentProductRow>();
  for (const item of items) {
    const key = item.product_name;
    const existing = map.get(key) ?? { name: key, qty: 0, revenue: 0, cost: 0, hasCost: item.unit_cost_frozen != null };
    existing.qty += item.quantity;
    existing.revenue += item.quantity * item.unit_price_frozen;
    if (item.unit_cost_frozen != null) { existing.cost += item.quantity * item.unit_cost_frozen; existing.hasCost = true; }
    map.set(key, existing);
  }
  const all = [...map.values()].sort((a, b) => b.revenue - a.revenue);
  const withCost = all.filter((p) => p.hasCost);
  const withoutCost = all.filter((p) => !p.hasCost);
  const totalRevenue = all.reduce((s, p) => s + p.revenue, 0);
  const totalCost = withCost.reduce((s, p) => s + p.cost, 0);
  const grossProfit = withCost.reduce((s, p) => s + (p.revenue - p.cost), 0);
  return { withCost, withoutCost, summary: { totalRevenue, totalCost, grossProfit } };
}
