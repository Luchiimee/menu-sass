"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useRef, Suspense } from "react"; // Agregamos Suspense aquí
import { createBrowserClient } from "@supabase/ssr";
import { useSearchParams } from 'next/navigation';
import { useRouter } from 'next/navigation';
import { displayTableLabel } from "@/lib/tableUtils";
import { getCashShiftRange, shouldReassignShift } from "@/lib/cashUtils";
import { orderDisplayTotals, itemsSubtotal } from "@/lib/orderTotals";
import OrderTotalsBreakdown from "@/components/dashboard/OrderTotalsBreakdown";
import {
  Loader2, ShoppingBag, Clock, CheckCircle, XCircle, Bike, Store, MapPin,
  CreditCard, Banknote, Trash2, ChefHat, Check, User, MessageCircle,
  LayoutGrid, List, Zap, Send, Phone, Printer, FileText,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Plus,
  LayoutList, Pencil, X, Search, Lock, Wallet, Copy, QrCode,
} from "lucide-react";
import QRCode from 'qrcode';
import Link from "next/link";
import { isAdminEmail, hasBetaAccess } from '@/lib/access';
import PosModal from '@/components/PosModal';
import { toast } from 'sonner';
const CUSTOM_STYLES = `
  @keyframes blink-alert {
    0%, 100% { background-color: #ef4444 !important; border-color: #b91c1c !important; color: white !important; }
    50% { background-color: #ffffff !important; border-color: #ef4444 !important; color: #ef4444 !important; }
  }
  .animate-table-call {
    animation: blink-alert 0.6s infinite ease-in-out !important;
    border-width: 6px !important; /* Más grueso para que se note */
    z-index: 50 !important;
  }
`;
// --- INTERFAZ PARA MESAS ---
interface Table {
    id: string;
    name: string;
    status: string;
    description?: string;
    needs_attention?: boolean;
}

const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);

function OrdersContent() {
    const [showConfirmPaymentModal, setShowConfirmPaymentModal] = useState<any>(null);
  // --- INICIALIZACIÓN DE HOOKS ---
  const router = useRouter(); // <--- ESTA ES LA LÍNEA QUE SOLUCIONA EL ERROR
  const searchParams = useSearchParams();
  const [selectedTableForDetail, setSelectedTableForDetail] = useState<any>(null); // Mesa seleccionada para ver detalle
  // Cambio de estado en curso en el detalle de mesa (guardando + 700 ms después): deshabilita los botones del footer.
  // El ref corta el segundo clic en el mismo instante; el estado atenúa los botones.
  const [statusBusy, setStatusBusy] = useState(false);
  const statusLockRef = useRef(false);
const [allProducts, setAllProducts] = useState<any[]>([]); // Lista de productos para agregar
const [isAddingItem, setIsAddingItem] = useState(false); // Estado de carga al agregar
const [showAddTools, setShowAddTools] = useState(false);
  // ESTADOS DE LA TABLA Y EDICIÓN
  const [editingTableId, setEditingTableId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const getArgentinaDate = (offset = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
};
// Estados para Reservas
  const [isResModalOpen, setIsResModalOpen] = useState(false);
  const [resTable, setResTable] = useState<any>(null);
  const [resData, setResData] = useState({ name: '', guests: '', date: '', time: '', description: '' });
const [productSearch, setProductSearch] = useState("");
  const [isManualMode, setIsManualMode] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualPrice, setManualPrice] = useState("");
  const [manualDesc, setManualDesc] = useState("");
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("grid");
  const [restaurantName, setRestaurantName] = useState("");
  const [isLocked, setIsLocked] = useState(true);
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [cashCloseHour, setCashCloseHour] = useState('00:00');
  const [thermalPrintingEnabled, setThermalPrintingEnabled] = useState(false);
  const [thermalPrinterName, setThermalPrinterName] = useState('');
  const [receiveWhatsapp, setReceiveWhatsapp] = useState(true);
  const [restaurantPhone, setRestaurantPhone] = useState<string | null>(null);
  const [showPhoneAlert, setShowPhoneAlert] = useState(false);
  const [newTableName, setNewTableName] = useState('');
  const [newTableDesc, setNewTableDesc] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCreatingTable, setIsCreatingTable] = useState(false);
  const [showTables, setShowTables] = useState(false);
  const [availableTables, setAvailableTables] = useState<Table[]>([]);
 const [selectedDate, setSelectedDate] = useState(getArgentinaDate());
  const dateInputRef = useRef<HTMLInputElement>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [businessType, setBusinessType] = useState<string | null>(null);
  const [currentPlan, setCurrentPlan] = useState<string | null>(null);
  // Venta de mostrador desde Pedidos (mismo punto de venta que Caja): turno abierto y acceso a Caja
  const [currentShiftId, setCurrentShiftId] = useState<string | null>(null);
  const [canSell, setCanSell] = useState(false);
  const [showPos, setShowPos] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeModalInfo, setUpgradeModalInfo] = useState({ title: '', desc: '', plan: '' });
  const [restaurantSlug, setRestaurantSlug] = useState<string | null>(null);
  const [copiedMesaId, setCopiedMesaId] = useState<string | null>(null);

  // --- FUNCIONES DE APOYO UI (Se mantienen igual) ---
const getStatusBadge = (status: string, orderType?: string) => {
    const isRetail = businessType === 'fraccionado' || businessType === 'unidad';

    switch (status) {
        case "pendiente":
            return <span className="bg-yellow-100 text-yellow-800 text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1"><Clock size={10} /> {isRetail ? 'Pedido Recibido' : 'Pendiente'}</span>;
        case "en_proceso":
            return <span className="bg-orange-100 text-orange-800 text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1">{isRetail ? <ShoppingBag size={10} /> : <ChefHat size={10} />} {isRetail ? 'Preparando' : 'Cocina'}</span>;
        case "en_camino":
            return <span className="bg-[#E8F7F1] text-ink text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1"><Bike size={10} /> {orderType === 'mesa' ? 'Sirviendo' : isRetail ? 'Pedido Enviado' : 'En camino'}</span>;
        case "entregado":
        case "completado":
            return <span className="bg-green-100 text-green-800 text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1"><Check size={10} /> {isRetail ? 'Entregado' : 'Finalizado'}</span>;
        default:
            return <span className="bg-gray-100 text-gray-800 text-[10px] px-2 py-0.5 rounded-full font-bold">{status}</span>;
    }
};

  const getWhatsAppLink = (phone: string, type: "notify" | "chat") => {
    let message = type === "notify" ? `Hola! 🛵 Tu pedido de *${restaurantName}* está en camino.` : "";
    return `whatsapp://send?phone=${phone}&text=${encodeURIComponent(message)}`;
  };

  const formatDateDisplay = (dateStr: string) => {
    const [year, month, day] = dateStr.split("-");
    return `${day}/${month}/${year}`;
  };

  const fetchTables = async (id: string) => {
    const { data } = await supabase.from('tables').select('*').eq('restaurant_id', id).order('name', { ascending: true });
    setAvailableTables(data || []);
  };

 const saveTable = async () => {
    // 1. Validaciones básicas
    if (!newTableName.trim()) return alert("Poné un nombre a la mesa");
    if (!restaurantId) return alert("No se encontró el ID del restaurante");

    setIsCreatingTable(true); // Empezamos a cargar

    try {
        if (editingTableId) {
            // EDITAR MESA
            const { error } = await supabase
                .from('tables')
                .update({ name: newTableName, description: newTableDesc })
                .eq('id', editingTableId);
            
            if (error) throw error; // Si hay error, vamos al catch
            setEditingTableId(null);
        } else {
            // CREAR MESA NUEVA
            const { error } = await supabase.from('tables').insert({
                restaurant_id: restaurantId, 
                name: newTableName, 
                description: newTableDesc, 
                status: 'libre'
            });

            if (error) throw error; // Si hay error, vamos al catch
            setShowTables(true);
        }

        // Si llegó acá es porque salió todo bien
        setNewTableName(''); 
        setNewTableDesc(''); 
        await fetchTables(restaurantId); // AHORA SÍ: esperamos a que refresque
        setIsModalOpen(false);

    } catch (err: any) {
        // 🚨 ESTO ES LO QUE TE VA A DECIR POR QUÉ FALLA
        console.error("Error completo:", err);
        alert("Error al guardar: " + (err.message || "Error desconocido"));
    } finally {
        // Esto se ejecuta SIEMPRE, así el botón vuelve a la normalidad
        setIsCreatingTable(false);
    }
};

  const openEditModal = (mesa: any) => {
    setEditingTableId(mesa.id);
    setNewTableName(mesa.name);
    setNewTableDesc(mesa.description || '');
    setIsModalOpen(true);
  };

 // --- FUNCIONES DE GESTIÓN DE MESAS ---

  const resetAttention = async (id: string) => {
    await supabase.from('tables').update({ needs_attention: false }).eq('id', id);
    if (restaurantId) fetchTables(restaurantId);
    setSelectedTableForDetail((prev: any) =>
        prev && prev.id === id ? { ...prev, needs_attention: false } : prev
    );
  };

  const toggleTableStatus = async (id: string, currentStatus: string) => {
    const newStatus = currentStatus === 'libre' ? 'reservada' : 'libre';
    await supabase.from('tables').update({ status: newStatus }).eq('id', id);
    if (restaurantId) fetchTables(restaurantId); 
  };

const addItemToOrder = async (order: any, customItem?: { name: string, price: number }) => {
    if (isAddingItem) return;
    setIsAddingItem(true);
    const newItem = {
        id: customItem ? `manual-${Date.now()}` : Math.random().toString(36).substr(2, 9),
        name: customItem ? customItem.name : '',
        price: customItem ? customItem.price : 0,
        quantity: 1,
        uniqueId: Math.random().toString(36).substr(2, 9),
        extrasList: []
    };
    const updatedItems = [...(order.items || []), newItem];
    const newTotal = Number(order.total) + Number(newItem.price);

    try {
        const { error } = await supabase.from('orders').update({ items: updatedItems, total: newTotal }).eq('id', order.id);
        if (!error) {
            setOrders(prev => prev.map(o => o.id === order.id ? { ...o, items: updatedItems, total: newTotal } : o));
            setSelectedTableForDetail((prev: any) => ({ ...prev, activeOrder: { ...prev.activeOrder, items: updatedItems, total: newTotal } }));
            setManualName(""); setManualPrice(""); setManualDesc(""); setIsManualMode(false);
        }
    } catch (err) { console.error(err); } finally { setIsAddingItem(false); }
  };

  const occupyTableManual = async (mesa: any) => {
    if (!restaurantId) return;

    // Buscar turno activo; si no hay, auto-crear uno con opened_type 'auto'
    let shiftId: string | null = null;
    const { data: activeShift } = await supabase
      .from('cash_shifts')
      .select('id')
      .eq('restaurant_id', restaurantId)
      .is('closed_at', null)
      .maybeSingle();

    if (activeShift) {
      shiftId = activeShift.id;
    } else {
      const { data: newShift } = await supabase
        .from('cash_shifts')
        .insert({ restaurant_id: restaurantId, opening_balance: 0, opened_type: 'auto' })
        .select('id')
        .single();
      shiftId = newShift?.id ?? null;
    }

    const { error } = await supabase.from("orders").insert({
        restaurant_id: restaurantId,
        table_number: mesa.name,
        customer_name: "Cliente Local",
        order_type: "mesa",
        status: "en_proceso",
        total: 0,
        items: [],
        payment_method: "efectivo",
        shift_id: shiftId,
    });
    if (!error) loadOrders();
  };

  const saveReservation = async () => {
    if (!resTable || !resData.name || !resData.guests) {
        alert("Nombre y cantidad de personas son obligatorios.");
        return;
    }
    const reservationDetails = {
        name: resData.name,
        guests: resData.guests,
        description: resData.description || "", 
        datetime: `${resData.date}T${resData.time}`
    };
    const { error } = await supabase
        .from('tables')
        .update({ status: 'reservada', reservation_info: reservationDetails })
        .eq('id', resTable.id);
    if (!error) {
        fetchTables(restaurantId!);
        setIsResModalOpen(false);
        setResData({ name: '', guests: '', date: '', time: '', description: '' });
    }
  };

  const deleteReservation = async (tableId: string) => {
    if (!confirm("¿Eliminar la reserva de esta mesa?")) return;
    const { error } = await supabase
        .from('tables')
        .update({ status: 'libre', reservation_info: null })
        .eq('id', tableId);
    if (!error) {
        fetchTables(restaurantId!);
        setIsResModalOpen(false);
    }
  };

  const updateStatus = async (id: string, newStatus: string) => {
    setOrders(prev => prev.map((o) => (o.id === id ? { ...o, status: newStatus } : o)));
    await supabase.from("orders").update({ status: newStatus }).eq("id", id);
  };

  // "Tomar Pedido" (pendiente → recibido). Si el turno del pedido ya se cerró, el pedido pasa al
  // turno vigente en el mismo update: los cierres excluyen los pendientes y, si no, no contaría
  // en ninguna caja. El turno se lee solo acá, no por cada pedido de la lista.
  const takeOrder = async (order: any) => {
    const update: { status: string; shift_id?: string } = { status: 'recibido' };
    setOrders(prev => prev.map((o) => (o.id === order.id ? { ...o, status: 'recibido' } : o)));
    if (order.status === 'pendiente' && order.shift_id && restaurantId) {
      const { data: shift } = await supabase
        .from('cash_shifts')
        .select('closed_at')
        .eq('id', order.shift_id)
        .maybeSingle();
      if (shouldReassignShift(order.status, shift?.closed_at)) {
        const { data: newShiftId, error: shiftError } = await supabase.rpc('get_or_create_shift', {
          p_restaurant_id: restaurantId,
        });
        if (shiftError || !newShiftId) {
          console.error('[orders] get_or_create_shift falló — el pedido queda en su turno cerrado:', {
            order_id: order.id,
            error_message: shiftError?.message,
          });
        } else {
          update.shift_id = newShiftId;
        }
      }
    }
    if (update.shift_id) setOrders(prev => prev.map((o) => (o.id === order.id ? { ...o, shift_id: update.shift_id } : o)));
    await supabase.from("orders").update(update).eq("id", order.id);
  };

  const confirmarPagoTransferencia = async (id: string) => {
    setOrders(prev => prev.map((o) => (o.id === id ? { ...o, pago_confirmado: true } : o)));
    await supabase.from("orders").update({ pago_confirmado: true }).eq("id", id);
  };

  // Mientras guarda y 700 ms después del cambio, los botones del footer quedan deshabilitados: el botón nuevo
  // aparece en la misma posición que el anterior y un segundo clic no debe activarlo.
  const STATUS_CLICK_LOCK_MS = 700;
  const withStatusLock = async (change: () => Promise<void>) => {
    if (statusLockRef.current) return;
    statusLockRef.current = true;
    setStatusBusy(true);
    try {
      await change();
    } finally {
      setTimeout(() => { statusLockRef.current = false; setStatusBusy(false); }, STATUS_CLICK_LOCK_MS);
    }
  };

  const acceptOrder = (order: any) => withStatusLock(async () => {
    await updateStatus(order.id, 'en_proceso');
    setSelectedTableForDetail((prev: any) =>
        prev ? { ...prev, activeOrder: { ...prev.activeOrder, status: 'en_proceso' } } : prev
    );
  });

  const markOrderDelivered = (order: any) => withStatusLock(async () => {
    await updateStatus(order.id, 'entregado');
    setSelectedTableForDetail((prev: any) =>
        prev ? { ...prev, activeOrder: { ...prev.activeOrder, status: 'entregado' } } : prev
    );
  });

  const deleteOrder = async (id: string) => {
    if (!confirm("¿Eliminar este pedido?")) return;
    setOrders(prev => prev.filter((o) => o.id !== id));
    await supabase.from("orders").delete().eq("id", id);
  };

  // Una venta cobrada no se borra: se anula (queda registrada como cancelada y deja de sumar en Caja).
  // Con el turno de caja ya cerrado no se puede tocar, porque el cierre guardó sus totales.
  const shiftClosedFor = (order: any) => !!order.shift_id && order.shift_id !== currentShiftId;
  const voidOrder = async (order: any) => {
    if (shiftClosedFor(order)) { toast.error('El turno de caja de esta venta ya está cerrado: no se puede anular.'); return; }
    if (!confirm(`¿Anular la venta de $${order.total}? Deja de sumar en la caja y queda registrada como anulada.`)) return;
    setOrders(prev => prev.map((o) => (o.id === order.id ? { ...o, status: 'cancelado' } : o)));
    const { error } = await supabase.from("orders").update({ status: 'cancelado' }).eq("id", order.id);
    if (error) { toast.error('No se pudo anular. Revisá la conexión.'); loadOrders(); }
  };

  const toggleWhatsapp = async () => {
    if (!receiveWhatsapp && (!restaurantPhone || restaurantPhone.trim() === "")) {
      setShowPhoneAlert(true); 
      return;
    }
    const newValue = !receiveWhatsapp;
    setReceiveWhatsapp(newValue);
    await supabase.from("restaurants").update({ receive_whatsapp: newValue }).eq("id", restaurantId);
  };
 
const loadOrders = async () => {
  if (!restaurantId || isLocked) return;
  try {
    const { start, end } = getCashShiftRange(selectedDate, cashCloseHour);

    let query = supabase
      .from("orders")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .neq("order_type", "apertura")
      .gte("created_at", start)
      .lt("created_at", end);
      
    const { data: ords } = await query.order("created_at", { ascending: false });
    setOrders(ords || []);
  } catch (e) {
    console.error("Error loadOrders:", e);
  }
};

  // --- 3. IMPRESIÓN ---

  // HTML del ticket compartido entre window.print() y QZ Tray
  const getTicketHTML = (order: any, paperWidth: string = '80mm'): string => {
    const bodyWidth = paperWidth === '58mm' ? 160 : 280;
    // Montos del pedido guardado: subtotal con extras y descuento completo (cupón + automático,
    // o por diferencia en pedidos viejos), sin recalcular envío ni total
    const totals = orderDisplayTotals(order);
    const subtotalProductos = totals ? totals.subtotal : itemsSubtotal(order.items);
    const costoEnvio = totals ? totals.envio : Number(order.delivery_cost || 0);
    const montoDescuento = totals ? totals.descuento : 0;
    const totalTexto = totals ? `$${totals.total.toLocaleString()}` : '—';
    // Con lo guardado no se puede separar el cupón del descuento automático: si hubo cupón se
    // nombra, pero el monto es el descuento total
    const rotuloDescuento = order.coupon_code ? `DESCUENTO (CUPÓN ${String(order.coupon_code).toUpperCase()})` : 'DESCUENTO';
    const itemsHtml = order.items.map((item: any) => `
        <div style="margin-bottom: 5px; font-size: 13px;">
            <div style="display: flex; justify-content: space-between;">
                <span>${item.quantity}x ${item.name.toUpperCase()}</span>
                <span>$${((item.price + (item.extrasList || []).reduce((a: number, e: any) => a + e.price * e.quantity, 0)) * item.quantity).toLocaleString()}</span>
            </div>
            ${item.extrasList?.map((e: any) => `<div style="font-size: 10px; margin-left: 10px;">+ ${e.quantity}x ${e.name.toUpperCase()} (POR UNIDAD)</div>`).join('') || ''}
        </div>`).join("");
    return `
        <html>
            <body style="font-family: monospace; width: ${bodyWidth}px; padding: 10px; margin: 0 auto; color: #000;">
              <div style="text-align: center; border-bottom: 2px dashed #000; padding-bottom: 10px; margin-bottom: 10px;">
    <h2 style="margin:0; font-size: 18px;">${restaurantName.toUpperCase()}</h2>
    ${order.order_type === 'mesa' ? `<h1 style="margin: 5px 0; font-size: 24px;">${displayTableLabel(order.table_number, true)}</h1>` : ''}
    <p style="margin: 5px 0; font-size: 12px;">TICKET #${order.id.slice(0, 5).toUpperCase()}</p>
    <p style="margin: 0; font-size: 10px;">${new Date(order.created_at).toLocaleString("es-AR", { hour12: false })}</p>
</div>
<div style="font-size: 12px; margin-bottom: 10px; border: 1px solid #000; padding: 8px; border-radius: 5px;">
    <p style="margin: 2px 0; font-size: 14px;"><strong>CLIENTE:</strong> ${order.customer_name.toUpperCase()}</p>
    <p style="margin: 2px 0; font-size: 14px;"><strong>WHATSAPP:</strong> ${order.customer_phone || 'NO INFORMADO'}</p>
    <p style="margin: 2px 0;"><strong>ENTREGA:</strong> ${order.order_type.toUpperCase()}${order.order_type === 'mostrador' && order.notes ? ` · ${String(order.notes).toUpperCase()}` : ''}</p>
    ${order.order_type !== 'mesa' && order.order_type !== 'mostrador' ? `
        ${order.scheduled_delivery_time && order.scheduled_delivery_time !== 'Inmediato' ? `
            <div style="margin: 8px 0; padding: 5px; border: 2px solid #000; text-align: center; font-size: 14px; background: #eee;">
                <strong>ENTREGA PROGRAMADA: ${order.scheduled_delivery_time.toUpperCase()}</strong>
            </div>
        ` : `
            <p style="margin: 4px 0;"><strong>HORARIO:</strong> LO ANTES POSIBLE</p>
        `}
    ` : ''}
</div>
                <div style="border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 5px 0; margin-bottom: 10px;">
                    ${itemsHtml}
                </div>
                <div style="font-size: 13px; line-height: 1.6;">
                    <div style="display: flex; justify-content: space-between;"><span>SUBTOTAL PRODUCTOS:</span><span>$${subtotalProductos.toLocaleString()}</span></div>
                    ${montoDescuento > 0 ? `<div style="display: flex; justify-content: space-between; color: #000;"><span>${rotuloDescuento}:</span><span>-$${montoDescuento.toLocaleString()}</span></div>` : ''}
                    ${costoEnvio > 0 ? `<div style="display: flex; justify-content: space-between;"><span>ENVÍO / DELIVERY:</span><span>+$${costoEnvio.toLocaleString()}</span></div>` : ''}
                    <div style="border-top: 2px dashed #000; padding-top: 8px; margin-top: 5px; font-size: 22px; font-weight: bold; display: flex; justify-content: space-between;"><span>TOTAL:</span><span>${totalTexto}</span></div>
                </div>
                <p style="text-align: center; font-size: 10px; margin-top: 25px; border-top: 1px solid #eee; padding-top: 10px;">GRACIAS POR TU COMPRA<br>Snappy Tu Menú Digital</p>
            </body>
        </html>`;
  };

  // Impresión térmica via QZ Tray — fallback silencioso a window.print()
  const handleThermalPrint = async (order: any) => {
    const qz = (window as any).qz;
    const paperWidth = localStorage.getItem('thermal_paper_width') || '80mm';

    const windowPrintFallback = () => {
      const pw = window.open("", "_blank");
      if (!pw) return;
      pw.document.write(getTicketHTML(order, paperWidth));
      pw.document.close();
      setTimeout(() => { pw.print(); pw.close(); }, 350);
    };

    if (!qz) {
      windowPrintFallback();
      toast.warning('Impresión automática falló — usando impresión manual', { duration: 4000 });
      return;
    }

    try {
      if (!qz.websocket.isActive()) {
        qz.security.setCertificatePromise((_resolve: (v: string) => void, reject: (e?: any) => void) => {
          fetch('/qz-certificate.pem').then(r => r.text()).then(_resolve).catch(reject);
        });
        qz.security.setSignatureAlgorithm('SHA512');
        qz.security.setSignaturePromise((toSign: string) => (resolve: (v: string) => void, reject: (e?: any) => void) => {
          fetch('/api/qz/sign', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ request: toSign }),
          }).then(r => r.json()).then(d => resolve(d.signature)).catch(reject);
        });
        await Promise.race([
          qz.websocket.connect({ usingSecure: true }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000)),
        ]);
      }
      const cfg = qz.configs.create(thermalPrinterName, { scaleContent: false, size: { width: 80, height: null }, units: 'mm' });
      await qz.print(cfg, [{ type: 'pixel', format: 'html', flavor: 'plain', data: getTicketHTML(order, paperWidth) }]);
    } catch (err: any) {
      console.error('[handleThermalPrint]', err.message);
      console.error('[handleThermalPrint] stack:', err.stack);
      windowPrintFallback();
      toast.warning('Impresión automática falló — usando impresión manual', { duration: 4000 });
    }
  };

  // Impresión normal (CIERRA PESTAÑA SOLA) — intacta salvo el if de intercepción al inicio
  const handlePrint = (order: any) => {
    if (thermalPrintingEnabled) { handleThermalPrint(order); return; }
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(getTicketHTML(order));
    printWindow.document.close();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 350);
  };

  const changeView = (newView: string) => {
    setView(newView);
    localStorage.setItem("ordersView", newView);
  };

  const copyMesaLink = (mesa: any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!restaurantSlug) return;
    navigator.clipboard.writeText(`https://snappy.uno/${restaurantSlug}?mesa=${mesa.id}`);
    setCopiedMesaId(mesa.id);
    setTimeout(() => setCopiedMesaId(null), 2000);
  };

  const downloadQR = async (mesa: any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!restaurantSlug) return;
    const url = `https://snappy.uno/${restaurantSlug}?mesa=${mesa.id}`;
    const dataUrl = await QRCode.toDataURL(url, { width: 400, margin: 2 });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `QR-${mesa.name}.png`;
    a.click();
  };

  // --- 4. EFECTOS (AUTH, CARGA Y TIEMPO REAL) ---
  useEffect(() => {
    const initApp = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: rest } = await supabase.from("restaurants").select("*").eq("user_id", user.id).single();
      
   if (rest) {
    setRestaurantName(rest.name);
    setRestaurantId(rest.id);
    setRestaurantPhone(rest.phone);
    setReceiveWhatsapp(rest.receive_whatsapp ?? true);
    setBusinessType(rest.business_type);
    setCurrentPlan(rest.subscription_plan);
    setCurrentShiftId(rest.current_shift_id ?? null);
    setCanSell(rest.subscription_plan === 'plus' || hasBetaAccess(user.email));
    setRestaurantSlug(rest.slug || null);
    setCashCloseHour(rest.cash_close_hour?.slice(0, 5) ?? '00:00');
    setThermalPrintingEnabled(!!rest.thermal_printing_enabled);
    setThermalPrinterName(rest.thermal_printer_name ?? '');
    if (rest.subscription_plan === 'plus') {
        setShowTables(true);
    }
    setIsLocked(rest.subscription_plan === "light" && !isAdminEmail(user.email));
}

      // --- AGREGADO: Cargar la vista guardada (Grilla o Lista) ---
      const savedView = localStorage.getItem("ordersView");
      if (savedView) setView(savedView);

      setLoading(false);
    };
    initApp();
  }, []);

useEffect(() => {
    const fetchProducts = async () => {
      if (!restaurantId) return;
      console.log("🔍 Cargando productos para ID:", restaurantId);
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('restaurant_id', restaurantId)
        .order('name', { ascending: true }); 
      
      if (error) console.error("❌ Error Supabase:", error);
      setAllProducts(data || []);
    };
    fetchProducts();
  }, [restaurantId]);

  useEffect(() => {
    loadOrders();
    if (restaurantId) fetchTables(restaurantId);
  }, [selectedDate, restaurantId, isLocked]);





const getActiveOrderForTable = (tableName: string) => {
    return orders.find(o => 
        o.order_type === 'mesa' && 
        o.table_number === tableName && 
        // 🚀 AHORA: Solo se libera si está 'completado' o 'cancelado'
        // 'entregado' significa que sigue en la mesa comiendo
        !['completado', 'cancelado'].includes(o.status)
    );
};


// Siempre apunta a la última versión de loadOrders (la usan el canal y el plan B de abajo)
const loadOrdersRef = useRef(loadOrders);
loadOrdersRef.current = loadOrders;

// 🚀 MOTOR DE TIEMPO REAL REFORZADO CON DIAGNÓSTICO
useEffect(() => {
    if (!restaurantId || isLocked) return;

    console.log("🛰️ J.A.R.V.I.S.: Iniciando escucha para restaurante:", restaurantId);

    const channel = supabase
        .channel('main-app-sync')
        .on('postgres_changes', { 
            event: '*', 
            schema: 'public', 
            table: 'orders' 
            // ❌ Mantenemos esto sin filtro de servidor por ahora para asegurar recepción
        }, (payload) => {
            const newData = payload.new as any;
            const oldData = payload.old as any;
            const eventType = payload.eventType;

            // 🔍 SENSOR DE DIAGNÓSTICO
            console.log(`🔔 Evento ${eventType} detectado en la red:`, payload);

            // Verificamos de quién es el pedido
            const resId = newData?.restaurant_id || oldData?.restaurant_id;

            if (!resId) {
                console.warn("⚠️ Advertencia: El payload no contiene restaurant_id. Verifique REPLICA IDENTITY FULL.");
            }

            // Si el ID no coincide, lo ignoramos silenciosamente
            if (resId && resId !== restaurantId) return;

            if (eventType === 'INSERT') {
                setOrders(prev => prev.some(o => o.id === newData.id) ? prev : [newData, ...prev]);
                // Si tiene audio habilitado, dispárelo aquí
            } 
            else if (eventType === 'UPDATE') {
                setOrders(prev => {
                    // Si el pedido ya estaba en pantalla por su ID, lo actualizamos sí o sí
                    const exists = prev.some(o => o.id === newData.id);
                    if (exists) {
                        return prev.map(o => o.id === newData.id ? { ...o, ...newData } : o);
                    }
                    // Si es nuevo para esta vista (ej. cambio de fecha), lo agregamos
                    if (newData.restaurant_id === restaurantId) {
                        return [newData, ...prev];
                    }
                    return prev;
                });
                
                // 🔔 Actualizar detalle lateral
                setSelectedTableForDetail((prevDetail: any) => {
                    if (prevDetail?.activeOrder?.id === newData.id) {
                        console.log("📋 Actualizando detalle lateral de mesa:", prevDetail.name);
                        return { ...prevDetail, activeOrder: { ...prevDetail.activeOrder, ...newData } };
                    }
                    return prevDetail;
                });
            }
        })
        .on('postgres_changes', { 
            event: 'UPDATE', 
            schema: 'public', 
            table: 'tables',
            filter: `restaurant_id=eq.${restaurantId}` 
        }, (payload) => {
            console.log("🛎️ Cambio en mesas detectado:", payload);
            fetchTables(restaurantId);
        })
        .subscribe((status) => {
            console.log("📡 Estado de la conexión Realtime:", status);
            // Al (re)conectar, o si el canal se cae, se vuelve a leer la lista: lo que llegó mientras
            // el websocket estaba caído no se reenvía solo
            if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
                loadOrdersRef.current();
            }
        });

    return () => { 
        console.log("🔌 Desconectando canal de comunicación.");
        supabase.removeChannel(channel); 
    };
}, [restaurantId, isLocked]);

  // Plan B del tiempo real: con la pestaña en segundo plano el navegador frena el websocket y puede
  // caerse sin avisar. Se relee la lista al volver a la pestaña, al recuperar internet y cada 30 s
  // mientras la pestaña está visible.
  useEffect(() => {
    if (!restaurantId || isLocked) return;
    const refresh = () => {
      if (document.visibilityState === 'visible') loadOrdersRef.current();
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    const timer = setInterval(refresh, 30000);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      clearInterval(timer);
    };
  }, [restaurantId, isLocked]);

  if (loading) {
    
    return (
      <div className="p-10 flex justify-center items-center min-h-screen">
        <Loader2 className="animate-spin text-fresco" />
      </div>
    );
  }
  const hasSalon = currentPlan === 'plus';

  // "Imprimir Comanda" del detalle de mesa: se muestra en en_proceso y en entregado, con la misma lógica de
  // plan (light → modal de mejora) y de impresión térmica (activa → no se muestra). Un solo bloque compartido.
  const renderTablePrintButton = (order: any) => {
    if (thermalPrintingEnabled) return null;
    return (
      <button
        onClick={() => {
            if (currentPlan === 'light') {
                setShowUpgradeModal(true);
            } else {
                handlePrint(order);
            }
        }}
        className={`w-full py-3 rounded-2xl font-black uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 transition-all border ${
            currentPlan === 'light'
            ? 'bg-white/5 text-gray-500 border-white/10'
            : 'bg-white/10 text-white border border-white/20 hover:bg-white/20'
        }`}
      >
        {currentPlan === 'light' ? <Lock size={16} /> : <Printer size={16} />} Imprimir Comanda
      </button>
    );
  };

 return (
<div className="max-w-full min-h-screen px-4 lg:px-6 pt-2 md:pt-2 lg:pt-8 relative font-sans">
      <style dangerouslySetInnerHTML={{ __html: CUSTOM_STYLES }} />
      {/* --- LÓGICA DE BLOQUEO --- */}
      {isLocked && (
        <div className="fixed inset-0 z-50 backdrop-blur-sm bg-white/60 flex items-center justify-center p-4">
          <div className="bg-white shadow-2xl p-10 rounded-[2.5rem] max-w-md w-full text-center border border-gray-100 relative">
            <button 
              onClick={() => router.push('/dashboard')} 
              className="absolute top-6 right-6 p-2 bg-gray-100 hover:bg-gray-200 rounded-full transition-colors"
            >
              <X size={20} className="text-gray-500" />
            </button>
            <div className="mx-auto w-16 h-16 bg-[#E8F7F1] rounded-full flex items-center justify-center mb-5 text-fresco">
              <Zap size={32} fill="currentColor" />
            </div>
            <h2 className="text-2xl font-bold mb-2 tracking-tighter uppercase italic">Gestor de Pedidos</h2>
           <p className="text-gray-500 mb-8 text-sm">El panel de pedidos en tiempo real está disponible desde el <b>Plan GO</b>.</p>
<div className="flex flex-col gap-3">
   <Link href="/dashboard/plan" className="w-full py-4 rounded-2xl font-bold bg-fresco text-white hover:bg-[#17A06D] transition shadow-lg uppercase text-xs tracking-widest text-center no-underline">
      Actualizar a GO <Zap size={18} fill="currentColor" className="inline ml-1" />
   </Link>
               <button onClick={() => router.push('/dashboard')} className="text-[10px] font-black text-gray-400 uppercase tracking-widest mt-2 hover:text-gray-600">
                 Volver al inicio
               </button>
            </div>
          </div>
        </div>
      )}

      <div className={`${isLocked ? "blur-sm pointer-events-none opacity-50 select-none overflow-hidden h-full" : ""}`}>
        
        {/* --- REGLÓN SUPERIOR --- */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 px-2">
            <div>
                <h1 className="text-3xl lg:text-5xl font-black flex items-center gap-3 text-gray-900 tracking-tighter uppercase italic">
                    Pedidos 
                    <div className="w-3 h-3 rounded-full bg-green-500 animate-pulse shadow-[0_0_10px_rgba(34,197,94,0.5)]" />
                </h1>
                <p className="text-[10px] lg:text-xs text-gray-400 font-bold uppercase tracking-[0.2em] mt-1">
                    Monitor en tiempo real
                </p>
            </div>

            <div className="flex items-center gap-2 md:ml-auto">
                {/* Sin mesas creadas el salón no ocupa lugar: queda solo este acceso para crear la primera */}
                {hasSalon && availableTables.length === 0 && (
                    <button onClick={() => setIsModalOpen(true)} className="flex items-center gap-1.5 px-3 py-2.5 rounded-2xl border border-gray-200 bg-white text-gray-600 text-[11px] font-black uppercase tracking-wide hover:border-fresco hover:text-fresco transition-all">
                        <Plus size={14} /> Mesa
                    </button>
                )}
                <button
                    onClick={() => {
                        if (!canSell) {
                            setUpgradeModalInfo({ title: "Venta de mostrador", desc: "Cobrá en el mostrador con tus productos y que entre en la caja. Disponible en el Plan Plus.", plan: "PLUS" });
                            setShowUpgradeModal(true);
                            return;
                        }
                        setShowPos(true);
                    }}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-fresco text-white text-xs font-black uppercase tracking-wide shadow-lg shadow-fresco/20 hover:bg-[#17A06D] active:scale-95 transition-all"
                >
                    {canSell ? <Plus size={16} strokeWidth={3} /> : <Lock size={14} />} Nueva venta
                </button>
            </div>

            <div className="flex items-center gap-4 bg-slate-900/90 backdrop-blur-md p-2.5 px-4 rounded-2xl border border-slate-800 shadow-2xl transition-all duration-300">
                <div className="flex items-center gap-3">
                    <div className={`relative p-2 rounded-xl transition-all duration-500 ${receiveWhatsapp ? 'bg-green-500/20 text-green-400 shadow-[0_0_15px_rgba(34,197,94,0.3)]' : 'bg-slate-800 text-slate-500'}`}>
                        <MessageCircle size={18} fill={receiveWhatsapp ? "currentColor" : "none"} className="relative z-10" />
                        {receiveWhatsapp && <span className="absolute inset-0 rounded-xl bg-green-500/20 animate-pulse"></span>}
                    </div>
                    <div className="flex flex-col">
                        <p className="text-white font-black text-[10px] leading-none mb-1 tracking-widest uppercase italic opacity-90">PEDIDOS</p>
                        <p className={`text-[9px] font-bold leading-tight uppercase transition-colors duration-300 ${receiveWhatsapp ? 'text-green-400' : 'text-slate-500'}`}>
                            {receiveWhatsapp ? "Panel y WhatsApp" : "Solo Panel"}
                        </p>
                    </div>
                </div>
                <button 
                    onClick={toggleWhatsapp} 
                    className={`group relative inline-flex h-6 w-11 items-center rounded-full transition-all duration-300 ${receiveWhatsapp ? 'bg-green-500' : 'bg-slate-700'}`}
                >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-lg transition-transform duration-300 ${receiveWhatsapp ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
            </div>
        </div>

        {/* --- BARRA DE CONTROL CENTRAL: BUSCADOR + FECHA --- */}
        <div className="flex flex-col gap-3 mb-4 px-2">
            {/* 1. BUSCADOR */}
          {/* BUSCADOR CON AYUDA VISUAL */}
<div className="flex flex-col gap-2 mb-1">
    {/* MENSAJE DE AYUDA (ARRIBA) */}
    <div className="flex items-center gap-1.5 ml-4">
        <div className="w-1 h-1 rounded-full bg-fresco animate-pulse" />
        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest italic">
            Buscá por nombre o ID <span className="text-gray-300">(sin usar el #)</span>
        </p>
    </div>

    {/* CONTENEDOR RELATIVO (Solo para el input y los iconos) */}
    <div className="relative group">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-fresco transition-colors" size={20} />
        <input 
            type="text"
            placeholder="Buscar pedido..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-4 bg-white border border-gray-100 rounded-[1.5rem] text-sm font-bold outline-none focus:ring-4 focus:ring-fresco/10 focus:border-fresco transition-all shadow-sm placeholder:text-gray-400 text-gray-900"
        />
        {searchTerm && (
            <button 
                onClick={() => setSearchTerm("")} 
                className="absolute right-4 top-1/2 -translate-y-1/2 bg-gray-100 p-1 rounded-full text-gray-500 hover:text-alert transition-colors"
            >
                <X size={14} />
            </button>
        )}
    </div>
</div>



            {/* 2. FILTROS DE FECHA Y VISTA */}
            <div className="flex flex-col lg:flex-row gap-3">
                <div className="flex-1 flex items-center justify-between bg-white p-2 rounded-[1.5rem] border border-gray-100 shadow-sm">
                    <div className="flex items-center gap-1 bg-gray-50 p-1 rounded-xl">
                        <button onClick={() => setSelectedDate(getArgentinaDate())} className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase transition-all ${selectedDate === getArgentinaDate() ? 'bg-white shadow-sm text-fresco' : 'text-gray-400'}`}>Hoy</button>
                        <button onClick={() => setSelectedDate(getArgentinaDate(-1))} className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase transition-all ${selectedDate === getArgentinaDate(-1) ? 'bg-white shadow-sm text-fresco' : 'text-gray-400'}`}>Ayer</button>
                    </div>
                    <div className="flex items-center gap-3">
                        <button onClick={() => dateInputRef.current?.showPicker()} className="p-2.5 bg-gray-50 text-gray-400 rounded-xl border border-gray-100 hover:text-fresco transition-colors">
                            <CalendarIcon size={18} />
                        </button>
                        <div className="flex flex-col items-end pr-2">
                            <span className="text-[10px] font-black text-gray-800 leading-none">{formatDateDisplay(selectedDate)}</span>
                            <input ref={dateInputRef} type="date" className="absolute opacity-0 pointer-events-none" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} />
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <div className="flex-1 lg:flex-none flex items-center gap-4 bg-green-500 text-white p-3 px-6 rounded-[1.5rem] shadow-lg shadow-green-200">
                        <div className="flex flex-col">
                            <span className="text-[8px] font-black uppercase tracking-widest opacity-80">Total del día</span>
                            <span className="text-xl font-black tracking-tighter">
                                ${orders.filter(o => (o.status === "completado" || o.status === "entregado") && o.order_type !== "apertura").reduce((acc, curr) => acc + Number(curr.total), 0).toLocaleString()}
                            </span>
                        </div>
                        <Zap size={20} fill="currentColor" className="opacity-40" />
                    </div>
                    <div className="flex bg-white p-1.5 rounded-[1.5rem] border border-gray-100 shadow-sm gap-1">
                        <button onClick={() => changeView("list")} className={`p-2.5 rounded-xl transition-all ${view === "list" ? "bg-gray-900 text-white shadow-md" : "text-gray-400"}`}><List size={20} /></button>
                        <button onClick={() => changeView("grid")} className={`p-2.5 rounded-xl transition-all ${view === "grid" ? "bg-gray-900 text-white shadow-md" : "text-gray-400"}`}><LayoutGrid size={20} /></button>
                    </div>
                </div>
            </div>
        </div>

        {/* ── CONTENEDOR PRINCIPAL: MESAS + COMANDAS ── */}
        <div className={`flex gap-4 px-2 flex-col ${hasSalon && availableTables.length > 0 ? 'lg:flex-row lg:items-start' : ''}`}>

        {/* ── COLUMNA MESAS (solo plus / max, y solo si hay mesas creadas) ── */}
        {hasSalon && availableTables.length > 0 && (
          <div className="shrink-0 lg:w-[360px]">
            <div className="bg-white border border-gray-100 rounded-[1.5rem] shadow-sm overflow-hidden">

              {/* Header */}
              <div className="p-3 flex items-center justify-between gap-2 border-b border-gray-50 bg-slate-50/30">
                {/* Toggle mobile + label */}
                <button
                  onClick={() => setShowTables(!showTables)}
                  className="flex items-center gap-2 hover:opacity-80 transition-all"
                >
                  <div className="p-1.5 rounded-xl bg-fresco text-white shadow-sm">
                    <Store size={15} />
                  </div>
                  <div className="flex flex-col items-start text-left">
                    <span className="text-[10px] font-black uppercase tracking-widest text-gray-700">Gestión de Salón</span>
                    <span className="text-[9px] text-gray-400 font-bold uppercase">{availableTables.length} mesas</span>
                  </div>
                  <ChevronDown size={15} strokeWidth={3} className={`text-gray-400 transition-transform lg:hidden ${showTables ? 'rotate-180' : ''}`} />
                </button>

                {/* Acciones lado derecho */}
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setIsModalOpen(true)}
                    className="p-1.5 rounded-xl bg-fresco text-white hover:bg-[#17A06D] transition-all"
                    title="Nueva mesa"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              {/* Tarjetas: en desktop siempre visibles, en mobile controlado por showTables */}
              <div className={`${showTables ? 'block' : 'hidden'} lg:block`}>
                  {/* Grid 2 columnas, tarjetas compactas */}
                  <div className="p-3">
                    <div className="grid grid-cols-2 gap-2">
                      {availableTables.map((mesa: any) => {
                        const activeOrder = getActiveOrderForTable(mesa.name);
                        const isOccupied = !!activeOrder;
                        const isCalling = Boolean(mesa.needs_attention);
                        const isPendingAcceptance = activeOrder?.status === 'pendiente';
                        const isWaitingPayment = activeOrder?.payment_status === 'esperando_confirmacion';
                        const paymentMethod = activeOrder?.payment_method;
                        const mesaLink = restaurantSlug ? `snappy.uno/${restaurantSlug}?mesa=${mesa.id}` : null;
                        const isCopied = copiedMesaId === mesa.id;

                        return (
                          <div
                            key={mesa.id}
                            onClick={() => setSelectedTableForDetail({ ...mesa, activeOrder })}
                            className={`relative rounded-2xl border-2 flex flex-col shadow-sm group cursor-pointer active:scale-[0.98] transition-all ${
                              isCalling ? 'animate-table-call ring-4 ring-alert/50' :
                              isPendingAcceptance ? 'border-brasa bg-brasa/10 ring-2 ring-brasa animate-pulse' :
                              isWaitingPayment ? 'border-brasa bg-brasa/10 ring-2 ring-brasa/10' :
                              isOccupied ? 'border-orange-300 bg-white' :
                              'border-gray-100 bg-white'
                            }`}
                          >
                            {/* Editar / borrar */}
                            <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                              <button onClick={(e) => { e.stopPropagation(); openEditModal(mesa); }} className="p-1 bg-white shadow-md rounded-full text-fresco hover:bg-[#F0FAF6]"><Pencil size={9} /></button>
                              <button onClick={(e) => { e.stopPropagation(); if(confirm(`¿Eliminar ${mesa.name}?`)) supabase.from('tables').delete().eq('id', mesa.id).then(() => fetchTables(restaurantId!)); }} className="p-1 bg-white shadow-md rounded-full text-alert hover:bg-alert/10"><Trash2 size={9} /></button>
                            </div>

                            {/* Botón apagar llamado */}
                            {isCalling && (
                              <button onClick={(e) => { e.stopPropagation(); resetAttention(mesa.id); }} className="absolute top-2 left-2 bg-black text-white p-1.5 rounded-full z-[120] border-2 border-white shadow-2xl animate-bounce">
                                <Check size={14} strokeWidth={4} className="text-green-400" />
                              </button>
                            )}

                            {/* Badge llamando al mozo */}
                            {isCalling && (
                              <div className="absolute -top-2.5 left-2 bg-alert text-white px-2 py-0.5 rounded-full text-[8px] font-black uppercase shadow-lg animate-bounce z-20">
                                🔔 Llamando al mozo
                              </div>
                            )}

                            {/* Badge pago pendiente */}
                            {isWaitingPayment && !isCalling && (
                              <div className="absolute -top-2.5 left-2 bg-brasa text-white px-2 py-0.5 rounded-full text-[8px] font-black uppercase shadow-lg animate-pulse z-20">
                                {paymentMethod === 'transferencia' ? 'Transf.' : 'Cobrar'}
                              </div>
                            )}

                            {/* Badge nuevo pedido sin aceptar */}
                            {isPendingAcceptance && !isCalling && (
                              <div className="absolute -top-2.5 left-2 bg-brasa text-white px-2 py-0.5 rounded-full text-[8px] font-black uppercase shadow-lg animate-bounce z-20">
                                🆕 Nuevo Pedido
                              </div>
                            )}

                            {/* Card body */}
                            <div className="px-3 pt-3 pb-3 flex flex-col gap-2">
                              <div className="flex items-center justify-between">
                                <span className={`font-black text-[11px] uppercase tracking-tight ${
                                  isCalling ? 'text-white' :
                                  isPendingAcceptance ? 'text-brasa' :
                                  isWaitingPayment ? 'text-brasa' :
                                  isOccupied ? 'text-orange-600' :
                                  'text-gray-700'
                                }`}>{mesa.name}</span>
                                <span className="text-base leading-none">{isCalling ? '🚨' : isPendingAcceptance ? '🆕' : isWaitingPayment ? '💳' : isOccupied ? '🔥' : '🍽️'}</span>
                              </div>
                              <p className={`text-[8px] font-black uppercase tracking-widest ${
                                isCalling ? 'text-white/80' :
                                isPendingAcceptance ? 'text-brasa' :
                                isWaitingPayment ? 'text-brasa' :
                                isOccupied ? 'text-orange-400' :
                                'text-gray-300'
                              }`}>
                                {isCalling ? 'Llamando al mozo' : isPendingAcceptance ? '¡Nuevo Pedido!' : isWaitingPayment ? 'Pago Pendiente' : isOccupied ? 'Ocupada' : 'Disponible'}
                              </p>
                              {isOccupied && (
                                <>
                                  <OrderTotalsBreakdown order={activeOrder} tone={isCalling ? 'inverse' : 'light'} align="left" />
                                  <p className={`text-sm font-black leading-tight ${isCalling ? 'text-white' : 'text-gray-900'}`}>
                                    ${activeOrder.total}
                                  </p>
                                </>
                              )}
                              <button
                                onClick={(e) => { e.stopPropagation(); setSelectedTableForDetail({ ...mesa, activeOrder }); }}
                                className={`w-full py-1.5 rounded-xl text-[9px] font-black uppercase flex items-center justify-center gap-1 active:scale-95 transition-all ${
                                  isCalling ? 'bg-white text-gray-900' :
                                  isPendingAcceptance ? 'bg-brasa text-white' :
                                  isWaitingPayment ? 'bg-brasa text-white' :
                                  isOccupied ? 'bg-gray-900 text-white' :
                                  'bg-gray-100 text-gray-600'
                                }`}
                              >
                                Abrir Mesa
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      {availableTables.length === 0 && (
                        <div className="col-span-2 py-8 text-center border-2 border-dashed border-gray-50 rounded-2xl">
                          <p className="text-[10px] font-black text-gray-300 uppercase italic">Sin mesas configuradas</p>
                          <button onClick={() => setIsModalOpen(true)} className="mt-2 text-[9px] font-black text-fresco uppercase">+ Nueva Mesa</button>
                        </div>
                      )}
                    </div>
                  </div>
              </div>

            </div>
          </div>
        )}

        {/* ── COLUMNA COMANDAS ── */}
        <div className="flex-1 min-w-0">

        {/* --- LISTADO DE PEDIDOS --- */}
        <div className={view === "list" ? "space-y-4" : "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 pb-20"}>
            {orders.length === 0 && (
                <div className="col-span-full py-20 text-center text-gray-400 bg-white rounded-[2.5rem] border border-dashed border-gray-100">
                    <ShoppingBag size={48} className="mx-auto mb-4 opacity-20" />
                    <p className="font-bold text-sm uppercase tracking-widest">No hay pedidos para esta fecha</p>
                </div>
            )}

          {orders
  .filter(order => {
    // 1. Limpiamos la búsqueda: pasamos a minúsculas y sacamos espacios de más (.trim())
    const term = searchTerm.toLowerCase().trim();
    
    // 2. Si no hay nada escrito, mostramos todo
    if (!term) return true;

    // 3. Comparamos contra nombre e ID (sin el # por si el usuario lo pone)
    const name = (order.customer_name || "").toLowerCase();
    const id = (order.id || "").toLowerCase();
    const cleanId = id.replace('#', ''); 

    return name.includes(term) || id.includes(term) || cleanId.includes(term);
  })
  .map((order) => (
                    <div key={order.id} id={`order-${order.id}`} className={`p-4 rounded-3xl transition-all duration-500 border-2 ${highlightedId === order.id ? 'border-fresco bg-[#F0FAF6] ring-4 ring-[#E8F7F1] scale-[1.02]' : 'border-white bg-white shadow-sm'}`}>
                        <div className="flex justify-between items-start mb-4 border-b border-gray-50 pb-4">
                            <div>
                                <div className="flex items-center gap-2 mb-2">
                                    <span className="font-mono font-bold text-gray-400 text-xs tracking-tighter">#{order.id.slice(0, 5)}</span>
                                    {getStatusBadge(order.status)}
                                </div>
                             <div className="space-y-1 mb-3">
    {/* Nombre y Apellido achicados (text-xs) */}
    <div className="text-xs font-black text-gray-900 tracking-tighter flex items-center gap-1.5 uppercase italic">
        <User size={13} className="text-gray-400" /> 
        {order.customer_name}
    </div>

    {/* WhatsApp más visible con estilo de botón suave */}
   {order.customer_phone && (
        <div className="flex items-center gap-1 text-[10px] font-black text-fresco bg-[#F0FAF6] w-fit px-2 py-1 rounded-lg border border-[#E8F7F1] shadow-sm mt-1">
            <Phone size={10} strokeWidth={3} /> 
            <span>{order.customer_phone}</span>
        </div>
    )}
</div>
                              
                                {order.order_type === 'delivery' && order.address && (
                                    <div className="flex items-center gap-1 text-[10px] font-black text-orange-600 bg-orange-50 w-fit px-2 py-0.5 rounded-md mt-1 border border-orange-100"><MapPin size={10} strokeWidth={3} /> {order.address}</div>
                                )}
                                <div className="flex flex-wrap gap-2 text-[9px] font-black uppercase tracking-widest mt-2">
                                    <span className={`flex items-center gap-1 px-2 py-1 rounded-lg ${order.order_type === 'mesa' ? 'bg-brasa text-white' : 'bg-gray-100 text-gray-500'}`}>
                                        {order.order_type === "delivery" ? <Bike size={12} /> : order.order_type === "retiro" || order.order_type === "mostrador" ? <Store size={12} /> : <MapPin size={12} />}
                                        {order.order_type === 'mesa' ? displayTableLabel(order.table_number, true) : order.order_type}
                                    </span>
                                    {order.order_type === 'mostrador' && order.notes && (
                                        <span className="flex items-center gap-1 bg-gray-900 text-white px-2 py-1 rounded-lg">{order.notes}</span>
                                    )}
                                    <span className="flex items-center gap-1 bg-gray-100 px-2 py-1 rounded-lg text-gray-500 italic border border-gray-200">
                                        {order.payment_method === "transferencia" ? <CreditCard size={12} /> : <Banknote size={12} />} {order.payment_method}
                                    </span>
                                    {/* 🚀 NUEVO: INDICADOR DE HORARIO (LO ANTES POSIBLE vs PROGRAMADO) */}
{order.order_type !== 'mesa' && order.order_type !== 'mostrador' && (
    <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border mt-2 w-fit transition-all ${
        order.scheduled_delivery_time && order.scheduled_delivery_time !== 'Inmediato'
        ? 'bg-fresco border-fresco text-white shadow-lg shadow-[#E8F7F1] animate-in zoom-in' // Resaltado si es para más tarde
        : 'bg-slate-100 border-slate-200 text-slate-500' // Estilo neutro si es inmediato
    }`}>
        {order.scheduled_delivery_time && order.scheduled_delivery_time !== 'Inmediato' 
            ? <CalendarIcon size={12} strokeWidth={3} /> 
            : <Zap size={12} fill="currentColor" />
        }
     <span className="text-[10px] font-black uppercase tracking-tight">
    {order.scheduled_delivery_time === 'Inmediato' || !order.scheduled_delivery_time
        ? (order.order_type === 'delivery' ? 'Enviar lo antes posible' : 'Retiro') 
        : `PROGRAMADO: ${order.scheduled_delivery_time}`}
</span>
    </div>
)}
                                </div>
                            </div>
                            <div className="text-right">
                                {order.coupon_code && (
                                    <div className="mb-2"><span className="text-[9px] font-black text-green-600 bg-green-50 px-2 py-1 rounded-lg border border-green-100 uppercase italic">Cupón: {order.coupon_code}</span></div>
                                )}
                                <OrderTotalsBreakdown order={order} className="mb-1" />
                                <p className="font-black text-2xl text-gray-900 tracking-tighter">${order.total}</p>
                                <p className="text-[11px] text-gray-500 mt-1 font-black bg-gray-100 px-2 py-0.5 rounded-lg w-fit ml-auto tracking-tighter italic">
                                    {new Date(order.created_at).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false })}
                                </p>
                            </div>
                        </div>

                        <div className={`space-y-3 mb-4 ${view === "grid" ? "max-h-48 overflow-y-auto" : ""}`}>
                            {order.items?.map((item: any, i: number) => (
                                <div key={i} className="border-b border-gray-50 pb-2 last:border-0">
                                    <div className="flex justify-between text-xs font-bold">
                                        <span className="text-gray-800"><span className="text-fresco">x{item.quantity}</span> {item.name}</span>
                                        <span className="font-black text-gray-900">${item.price * item.quantity}</span>
                                    </div>
                                    {item.extrasList?.map((extra: any, j: number) => (
                                        <div key={j} className="pl-3 mt-0.5 flex justify-between text-[10px] text-gray-400 font-bold italic">
                                            <span>+ {extra.quantity} {extra.name}{extra.price > 0 ? ' (por unidad)' : ''}</span>
                                            {extra.price > 0 && <span>${extra.price * extra.quantity * item.quantity}</span>}
                                        </div>
                                    ))}
                                </div>
                            ))}
                        </div>

                        {order.description && (
                            <div className="mt-3 p-3 bg-brasa/10 border-l-4 border-brasa rounded-r-2xl">
                                <p className="text-xs text-ink font-medium italic">"{order.description}"</p>
                            </div>
                        )}

  <div className="flex flex-col gap-2 pt-4 border-t border-gray-50 mt-auto">
    {/* Botón de Ticket — oculto si impresión térmica activa */}
    {!thermalPrintingEnabled && (
    <button
        onClick={() => {
            if (currentPlan === 'light') {
                setUpgradeModalInfo({
                    title: "Impresión de Tickets",
                    desc: "Actualizá al Plan GO para poder imprimir comandas y tickets de venta.",
                    plan: "GO"
                });
                setShowUpgradeModal(true);
            } else {
                handlePrint(order);
            }
        }}
        className={`w-full py-3 rounded-xl text-[10px] font-black uppercase flex items-center justify-center gap-2 transition-all border ${
            currentPlan === 'light'
            ? 'bg-gray-50 text-gray-300 border-gray-100'
            : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border-transparent'
        }`}
    >
        {currentPlan === 'light' ? <Lock size={14} /> : <Printer size={14} />}
        Imprimir Comanda
    </button>
    )}

    {/* Confirmar pago por transferencia (delivery/retiro) */}
    {order.order_type !== 'mesa' && order.payment_method === 'transferencia' && !order.pago_confirmado && (order.status === 'pendiente' || order.status === 'recibido') && (
    <button
        onClick={() => confirmarPagoTransferencia(order.id)}
        className="w-full bg-fresco text-white py-3 rounded-xl text-xs font-black uppercase flex items-center justify-center gap-2"
    >
        <Check size={14} /> Confirmar Pago
    </button>
    )}

    {/* 🚀 LÓGICA DE SEPARACIÓN: MESA vs DELIVERY */}
    {order.order_type === 'mesa' ? (
        /* 🍽️ SI ES MESA: No mostramos botones de flujo, solo info */
        <div className="py-3 px-4 bg-[#F0FAF6] rounded-xl border border-[#E8F7F1] text-center animate-in fade-in">
            <p className="text-[9px] font-black text-fresco uppercase tracking-widest leading-none">
                Gestionado desde panel de salón
            </p>
        </div>
    ) : (
        /* 🛵 SI ES DELIVERY/RETIRO: Flujo normal con "Tomar Pedido" inicial */
        <>
            {order.status === "cancelado" && (
                <div className="flex items-center justify-center gap-2 py-3 px-4 bg-alert/10 border border-alert/20 rounded-xl animate-in fade-in">
                    <X size={14} className="text-alert shrink-0" />
                    <span className="text-[10px] font-black text-alert uppercase tracking-widest">{order.order_type === 'mostrador' ? 'Anulada' : 'Rechazado'}</span>
                </div>
            )}

            {order.status === "pendiente" && (
                <div className="flex gap-2">
                    <button onClick={() => updateStatus(order.id, "cancelado")} className="bg-alert/10 text-alert hover:bg-alert/10 px-4 py-3 rounded-xl text-xs font-black uppercase flex-1">Rechazar</button>
                    <button onClick={() => { takeOrder(order); if (thermalPrintingEnabled) { handleThermalPrint(order); } }} className="bg-fresco text-white px-6 py-3 rounded-xl text-xs font-black uppercase flex-1 flex items-center justify-center gap-2">
                        <Check size={14} /> Tomar Pedido
                    </button>
                </div>
            )}

            {order.status === "recibido" && (
                <button onClick={() => updateStatus(order.id, "en_proceso")} className="w-full bg-orange-500 text-white py-3 rounded-xl text-xs font-black uppercase">
                    {businessType === 'fraccionado' ? 'Preparar Paquete' : 'Enviar a Cocina'}
                </button>
            )}
{order.status === "en_proceso" && (
    <button 
        onClick={() => updateStatus(order.id, "en_camino")} 
        className="w-full bg-fresco text-white px-6 py-3 rounded-xl text-xs font-black uppercase animate-in zoom-in text-center"
    >
        {/* 🚀 CAMBIO DE TEXTO SEGÚN TIPO */}
        {order.order_type === 'retiro' ? 'Notificar: Pedido Listo' : 'Enviar Pedido'}
    </button>
)}

{order.status === "en_camino" && (
    <button 
        onClick={() => updateStatus(order.id, "entregado")} 
        className="w-full bg-green-600 text-white py-3 rounded-xl text-[10px] font-black uppercase flex items-center justify-center gap-2 shadow-md animate-in zoom-in text-center"
    >
        <CheckCircle size={14} /> 
        {order.order_type === 'retiro' ? 'Entregar al Cliente' : 'Finalizar Pedido'}
    </button>
)}
        </>
    )}

    {/* BOTONES COMUNES PARA TODOS AL FINALIZAR (Chat / Borrar) */}
    {(order.status === "completado" || order.status === "entregado" || order.status === "cancelado") && (
        <div className="flex gap-2 animate-in zoom-in">
            {order.customer_phone && (
                <a href={getWhatsAppLink(order.customer_phone, "chat")} className="flex-1 bg-green-50 text-green-700 border border-green-100 px-3 py-3 rounded-xl hover:bg-green-100 transition-all flex items-center justify-center gap-2 font-black text-[10px] no-underline uppercase">Chat Directo</a>
            )}
            {order.status === "cancelado" ? (
                <button onClick={() => deleteOrder(order.id)} title="Eliminar" className="text-gray-400 hover:text-alert p-3 bg-gray-50 rounded-xl border border-gray-100"><Trash2 size={16} /></button>
            ) : shiftClosedFor(order) ? (
                <span title="El turno de caja ya está cerrado" className="flex-1 py-3 text-center text-[9px] font-black uppercase tracking-widest text-gray-300 bg-gray-50 rounded-xl border border-gray-100">Caja cerrada</span>
            ) : (
                <button onClick={() => voidOrder(order)} className="flex-1 text-gray-500 hover:text-alert hover:border-alert/30 py-3 bg-gray-50 rounded-xl border border-gray-100 text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5"><XCircle size={14} /> Anular</button>
            )}
        </div>
    )}
</div>
                    </div>
                ))}
        </div>
        </div>{/* fin columna comandas */}
        </div>{/* fin side-by-side wrapper */}

        {/* --- MODAL PARA CREAR MESA --- */}
        {isModalOpen && (
          <div className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white rounded-[2.5rem] p-8 max-w-sm w-full shadow-2xl relative">
              <button onClick={() => setIsModalOpen(false)} className="absolute top-6 right-6 text-gray-400 hover:text-gray-900"><XCircle size={24} /></button>
              <h3 className="text-xl font-black text-gray-900 mb-6 tracking-tighter uppercase italic">{editingTableId ? 'Editar Mesa' : 'Nueva Mesa'}</h3>
              <div className="space-y-5">
                <div>
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Nombre de la Mesa *</label>
                  <input type="text" placeholder="Ej: Mesa 1" value={newTableName} onChange={(e) => setNewTableName(e.target.value)} className="w-full mt-1 p-4 bg-gray-50 border-2 border-gray-100 rounded-2xl text-sm font-black text-gray-900 focus:border-fresco outline-none" />
                </div>
                <div>
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Descripción (Opcional)</label>
                  <input type="text" placeholder="Ej: Planta alta" value={newTableDesc} onChange={(e) => setNewTableDesc(e.target.value)} className="w-full mt-1 p-4 bg-gray-50 border-2 border-gray-100 rounded-2xl text-sm font-black text-gray-900 focus:border-fresco outline-none" />
                </div>
                <button onClick={saveTable} disabled={isCreatingTable} className="w-full py-4 bg-fresco text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg hover:bg-[#17A06D] disabled:opacity-50 flex items-center justify-center gap-2">
                  {isCreatingTable ? <Loader2 className="animate-spin" size={16} /> : <CheckCircle size={16} />}
                  {isCreatingTable ? 'Guardando...' : 'Confirmar'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      {/* --- VENTA DE MOSTRADOR (components/PosModal.tsx) --- */}
      {showPos && restaurantId && (
        <PosModal
          restaurantId={restaurantId}
          shiftId={currentShiftId}
          onClose={() => setShowPos(false)}
          onSaved={(order: any) => setOrders(prev => prev.some(o => o.id === order.id) ? prev : [order, ...prev])}
          onPrint={currentPlan === 'light' ? undefined : (order: any) => handlePrint(order)}
        />
      )}

      {/* --- MODAL DE UPGRADE PRO REUTILIZABLE --- */}
      {showUpgradeModal && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white rounded-[3rem] p-8 max-w-sm w-full shadow-2xl text-center relative overflow-hidden animate-in zoom-in-95 duration-300">
            
            {/* Decoración de fondo */}
            <div className="absolute -top-10 -right-10 w-32 h-32 bg-[#F0FAF6] rounded-full opacity-50 blur-3xl"></div>
            
            <div className="relative z-10">
              <div className="w-16 h-16 bg-gray-900 text-white rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-xl">
                <Lock size={30} />
              </div>
              
              <h3 className="text-2xl font-black text-gray-900 mb-2 uppercase italic tracking-tighter">
                {upgradeModalInfo.title}
              </h3>
              
              <p className="text-gray-500 text-xs mb-8 font-medium leading-relaxed px-2 text-center">
                {upgradeModalInfo.desc} <br/><br/>
                Subí al <span className="text-fresco font-black">Plan {upgradeModalInfo.plan}</span> para desbloquear esta y muchas funciones más.
              </p>

              <div className="flex flex-col gap-3">
                <Link 
                  href="/dashboard/plan" 
                  className="w-full bg-fresco text-white py-4 rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-[#B8E8D4] hover:bg-[#17A06D] transition-all flex items-center justify-center gap-2 no-underline"
                >
                  Ver Planes <Zap size={14} fill="currentColor" />
                </Link>
                
                <button 
                  onClick={() => setShowUpgradeModal(false)}
                  className="w-full py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest hover:text-gray-600 transition-colors bg-transparent border-none cursor-pointer"
                >
                  Tal vez más tarde
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* 🛒 MODAL POS: DETALLE DE MESA Y AGREGAR PRODUCTOS */}
{selectedTableForDetail && (
    <div className="fixed inset-0 z-[1000] flex items-center justify-end bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-300">
        <div className="bg-white w-full max-w-md h-full rounded-[3rem] shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-500">
            {/* Header del Modal */}
            <div className="p-8 border-b flex justify-between items-center bg-gray-50/50">
               <div>
    <span className="bg-fresco text-white text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-widest">
        {selectedTableForDetail.name}
    </span>
    {selectedTableForDetail.activeOrder ? (
      <>
        <h3 className="text-2xl font-black italic uppercase tracking-tighter text-gray-900 mt-2">
            {selectedTableForDetail.activeOrder.customer_name}
        </h3>
        <p className="text-fresco font-bold text-xs flex items-center gap-1 mt-1">
            <Phone size={12} strokeWidth={3}/> {selectedTableForDetail.activeOrder.customer_phone}
        </p>
      </>
    ) : (
      <h3 className="text-xl font-black italic uppercase tracking-tighter text-gray-400 mt-2">Mesa Libre</h3>
    )}
    {selectedTableForDetail.needs_attention && (
        <button
            onClick={() => resetAttention(selectedTableForDetail.id)}
            className="mt-2 w-full py-2 bg-alert/10 text-alert border border-alert/20 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-all"
        >
            <Check size={14} strokeWidth={3} /> Atendido — Apagar Llamado
        </button>
    )}
</div>
                <button onClick={() => setSelectedTableForDetail(null)} className="p-3 bg-white rounded-full shadow-lg text-gray-400 hover:text-gray-900 transition-all active:scale-90"><X size={24} strokeWidth={3}/></button>
            </div>

            {/* Cuerpo con scroll */}
            <div className="flex-1 overflow-y-auto p-8 space-y-6 no-scrollbar">
                {/* Link de mesa + QR — siempre visible */}
                {restaurantSlug && (
                    <div className="pb-2 border-b border-dashed border-gray-100">
                        <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-3">Link de mesa</p>
                        <div className="flex items-center gap-2 bg-gray-50 p-3 rounded-2xl border border-gray-100">
                            <span className="text-[10px] font-bold text-gray-500 flex-1 truncate">
                                snappy.uno/{restaurantSlug}?mesa={selectedTableForDetail.id}
                            </span>
                            <button
                                onClick={(e) => copyMesaLink(selectedTableForDetail, e)}
                                className={`p-2 rounded-xl transition-all shrink-0 ${copiedMesaId === selectedTableForDetail.id ? 'bg-green-500 text-white' : 'bg-white border border-gray-200 text-gray-400 hover:bg-gray-100'}`}
                            >
                                {copiedMesaId === selectedTableForDetail.id ? <Check size={12} strokeWidth={3} /> : <Copy size={12} />}
                            </button>
                            <button
                                onClick={(e) => downloadQR(selectedTableForDetail, e)}
                                className="p-2 bg-gray-900 text-white rounded-xl text-[9px] font-black uppercase flex items-center gap-1 hover:bg-gray-700 transition-all shrink-0"
                            >
                                <QrCode size={12} /> QR
                            </button>
                        </div>
                    </div>
                )}

                {/* Libre state: Ocupar + Reservar */}
                {!selectedTableForDetail.activeOrder && (
                    <div className="flex gap-3">
                        <button
                            onClick={() => { occupyTableManual(selectedTableForDetail); setSelectedTableForDetail(null); }}
                            className="flex-1 py-3 bg-gray-900 text-white rounded-2xl text-[10px] font-black uppercase flex items-center justify-center gap-2 active:scale-95 transition-all"
                        >
                            <User size={14} /> Ocupar Mesa
                        </button>
                        <button
                            onClick={() => { setResTable(selectedTableForDetail); setResData({ name: selectedTableForDetail.reservation_info?.name || '', guests: selectedTableForDetail.reservation_info?.guests || '', date: selectedTableForDetail.reservation_info?.datetime?.split('T')[0] || '', time: selectedTableForDetail.reservation_info?.datetime?.split('T')[1] || '', description: selectedTableForDetail.reservation_info?.description || '' }); setIsResModalOpen(true); setSelectedTableForDetail(null); }}
                            className="flex-1 py-3 bg-white border border-gray-200 text-gray-600 rounded-2xl text-[10px] font-black uppercase flex items-center justify-center gap-2 active:scale-95 transition-all"
                        >
                            <CalendarIcon size={14} /> Reservar
                        </button>
                    </div>
                )}

                {/* Occupied content */}
                {selectedTableForDetail.activeOrder && (
                  <>
                {selectedTableForDetail.activeOrder.payment_status === 'esperando_confirmacion' && (
                    <div className="bg-brasa text-white p-5 rounded-3xl shadow-xl animate-in zoom-in mb-6">
                        <div className="flex items-center gap-3 mb-2">
                            <Wallet size={24} />
                            <h4 className="font-black uppercase italic tracking-tighter">Confirmación de Pago</h4>
                        </div>
                        <p className="text-[11px] font-bold opacity-90 leading-tight">
                            El cliente indica que desea pagar por: <span className="bg-white text-brasa px-2 py-0.5 rounded ml-1">{selectedTableForDetail.activeOrder.payment_method?.toUpperCase()}</span>
                        </p>

                        {selectedTableForDetail.activeOrder.payment_method === 'transferencia' && (
                            <div className="mt-3 p-3 bg-white/10 rounded-2xl border border-white/20">
                                <p className="text-[9px] font-black text-brasa/10 uppercase mb-1">Nombre informado en transferencia:</p>
                                <p className="text-sm font-black">{selectedTableForDetail.activeOrder.payer_name || 'No informado'}</p>
                            </div>
                        )}
                    </div>
                )}
                <div className="space-y-3">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] ml-1">Consumo de la mesa</p>
                    {selectedTableForDetail.activeOrder.items?.map((item: any, i: number) => (
                        <div key={i} className="flex justify-between items-center bg-gray-50 p-4 rounded-3xl border border-gray-100 shadow-sm">
                            <div className="flex flex-col">
                                <span className="text-sm font-black text-gray-800 leading-none mb-1">{item.name}</span>
                                <span className="text-[10px] font-bold text-fresco uppercase">Cantidad: {item.quantity}</span>
                            </div>
                            <span className="text-sm font-black text-gray-900">${item.price * item.quantity}</span>
                        </div>
                    ))}
                </div>

                {/* 🔍 SECCIÓN DE ADICIÓN DE PRODUCTOS */}
              {/* 🛒 SECCIÓN DE ADICIÓN DE PRODUCTOS (POS) */}
                <div className="pt-6 border-t border-dashed border-gray-200">
                    {!showAddTools ? (
                        /* 1. BOTÓN PRINCIPAL (Lo primero que se ve) */
                        <button 
                            onClick={() => setShowAddTools(true)}
                            className="w-full py-4 bg-fresco text-white rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] flex items-center justify-center gap-2 hover:bg-[#17A06D] shadow-lg shadow-[#B8E8D4] transition-all active:scale-95"
                        >
                            <Plus size={18} strokeWidth={3} /> Agregar al pedido
                        </button>
                    ) : (
                        /* 2. PANEL DESPLEGADO */
                        <div className="space-y-4 animate-in slide-in-from-top-4 duration-300">
                            <div className="flex items-center justify-between">
                                <p className="text-[10px] font-black text-fresco uppercase tracking-widest">Añadir nuevos items</p>
                                <button onClick={() => { setShowAddTools(false); setIsManualMode(false); }} className="p-1 text-gray-400 hover:text-alert"><X size={16} /></button>
                            </div>

                            {/* SELECTOR: LISTA O MANUAL */}
                            <div className="flex bg-gray-100 p-1 rounded-xl gap-1">
                                <button onClick={() => setIsManualMode(false)} className={`flex-1 py-2 rounded-lg text-[9px] font-black uppercase transition-all ${!isManualMode ? 'bg-white shadow-sm text-fresco' : 'text-gray-400'}`}>Mis Productos</button>
                                <button onClick={() => setIsManualMode(true)} className={`flex-1 py-2 rounded-lg text-[9px] font-black uppercase transition-all ${isManualMode ? 'bg-white shadow-sm text-orange-600' : 'text-gray-400'}`}>Carga Manual</button>
                            </div>

                            {isManualMode ? (
                                /* 📝 CARGA MANUAL CON NOMBRE, DESC Y PRECIO */
                                <div className="bg-orange-50 p-4 rounded-3xl border border-orange-100 space-y-3 animate-in fade-in">
                                    <input type="text" placeholder="Nombre (Ej: Descorche)" value={manualName} onChange={(e) => setManualName(e.target.value)} className="w-full p-3 bg-white rounded-xl border-none text-xs font-bold shadow-sm outline-none" />
                                    <input type="text" placeholder="Descripción (Ej: Vino tinto)" value={manualDesc} onChange={(e) => setManualDesc(e.target.value)} className="w-full p-3 bg-white rounded-xl border-none text-xs font-bold shadow-sm outline-none" />
                                    <input type="number" placeholder="Precio ($)" value={manualPrice} onChange={(e) => setManualPrice(e.target.value)} className="w-full p-3 bg-white rounded-xl border-none text-xs font-bold shadow-sm outline-none" />
                                    <button 
                                        onClick={() => {
                                            addItemToOrder(selectedTableForDetail.activeOrder, { name: manualName, price: Number(manualPrice) });
                                            setManualName(""); setManualDesc(""); setManualPrice("");
                                        }}
                                        disabled={!manualName || !manualPrice || isAddingItem}
                                        className="w-full py-3 bg-orange-600 text-white rounded-xl font-black uppercase text-[10px] tracking-widest active:scale-95 disabled:opacity-50"
                                    >
                                        {isAddingItem ? 'Agregando...' : 'Confirmar Item Manual'}
                                    </button>
                                </div>
                            ) : (
                                /* 🔎 BUSCADOR Y LISTA DE PRODUCTOS CARGADOS */
                                <div className="space-y-3 animate-in fade-in">
                                    <div className="relative">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                                        <input 
                                            type="text" placeholder="Buscar mi producto..." 
                                            value={productSearch} onChange={(e) => setProductSearch(e.target.value)}
                                            className="w-full pl-9 pr-4 py-3 bg-gray-50 rounded-xl border-none text-xs font-bold outline-none focus:ring-2 focus:ring-fresco/20"
                                        />
                                    </div>
                                    <div className="grid grid-cols-1 gap-2 max-h-[300px] overflow-y-auto pr-2 no-scrollbar">
                                        {allProducts
                                            .filter(p => p.name.toLowerCase().includes(productSearch.toLowerCase()))
                                            .map((prod) => (
                                                <button 
                                                    key={prod.id}
                                                    onClick={() => addItemToOrder(selectedTableForDetail.activeOrder, { name: prod.name, price: Number(prod.price) })}
                                                    disabled={isAddingItem}
                                                    className="flex justify-between items-center p-4 bg-white hover:bg-fresco hover:text-white group rounded-2xl border border-gray-100 transition-all text-left shadow-sm active:scale-95"
                                                >
                                                    <div className="flex flex-col">
                                                        <span className="text-xs font-black uppercase tracking-tight">{prod.name}</span>
                                                        <span className="text-[8px] font-bold text-gray-400 group-hover:text-[#E8F7F1] uppercase italic line-clamp-1">{prod.description}</span>
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-[11px] font-black text-fresco group-hover:text-white">${prod.price}</span>
                                                        <div className="bg-[#F0FAF6] text-fresco p-1.5 rounded-lg group-hover:bg-white/20 group-hover:text-white"><Plus size={14} strokeWidth={4}/></div>
                                                    </div>
                                                </button>
                                            ))
                                        }
                                        {allProducts.length > 0 && allProducts.filter(p => p.name.toLowerCase().includes(productSearch.toLowerCase())).length === 0 && (
                                            <div className="text-center py-6 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-100">
                                                <p className="text-[10px] font-black text-gray-400 uppercase">No encontramos "{productSearch}"</p>
                                                <button onClick={() => setIsManualMode(true)} className="mt-2 text-[9px] font-black text-fresco uppercase underline">Crear item manual</button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
                  </>
                )}

            </div>


            {/* 💰 FOOTER COMPACTO (Se esconde al agregar productos) */}
            {selectedTableForDetail.activeOrder && !showAddTools && (
                <div className="p-6 bg-gray-900 text-white rounded-t-[2.5rem] animate-in slide-in-from-bottom-5 duration-300">
                    <div className="flex justify-between items-end mb-4 px-2">
                        <div className="flex flex-col">
                            <OrderTotalsBreakdown order={selectedTableForDetail.activeOrder} tone="dark" align="left" className="mb-1.5 min-w-[140px]" />
                            <span className="text-[8px] font-black text-gray-500 uppercase tracking-widest mb-0.5">Total acumulado</span>
                            <span className="text-2xl font-black italic tracking-tighter text-white">
                                ${selectedTableForDetail.activeOrder.total}
                            </span>
                        </div>
                        <Zap size={22} className="text-yellow-400 fill-yellow-400 opacity-50" />
                    </div>

                    {selectedTableForDetail.activeOrder.status === 'pendiente' ? (
                        /* Pedido sin aceptar: único CTA */
                        <button
                            onClick={() => acceptOrder(selectedTableForDetail.activeOrder)}
                            disabled={statusBusy}
                            className="w-full py-4 bg-green-500 text-white rounded-2xl font-black uppercase text-[12px] tracking-widest flex items-center justify-center gap-2 shadow-xl shadow-green-500/30 hover:bg-green-600 active:scale-95 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            <CheckCircle size={18} /> Aceptar Pedido
                        </button>
                    ) : selectedTableForDetail.activeOrder.status === 'en_proceso' ? (
                        /* En cocina: imprimir arriba; el botón que cambia de estado queda abajo, en la misma posición que "Aceptar Pedido" */
                        <div className="flex flex-col gap-3">
                        {renderTablePrintButton(selectedTableForDetail.activeOrder)}
                        <button
                            onClick={() => markOrderDelivered(selectedTableForDetail.activeOrder)}
                            disabled={statusBusy}
                            className="w-full py-4 bg-brasa text-white rounded-2xl font-black uppercase text-[12px] tracking-widest flex items-center justify-center gap-2 shadow-xl shadow-brasa/30 hover:bg-brasa active:scale-95 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            <Zap size={18} /> Marcar Entregado
                        </button>
                        </div>
                    ) : selectedTableForDetail.activeOrder.status === 'entregado' ? (
                    <div className="flex flex-col gap-2">
                        {/* Botón Imprimir más chico */}
                        {renderTablePrintButton(selectedTableForDetail.activeOrder)}


<button
    onClick={() => setShowConfirmPaymentModal(selectedTableForDetail.activeOrder)}
    disabled={statusBusy}
    className="w-full py-3 bg-green-500 text-white rounded-2xl font-black uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 shadow-xl hover:bg-green-600 active:scale-95 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
>
    <CheckCircle size={16} /> Confirmar Pago y Cerrar
</button>
                    </div>
                    ) : (
                        <div className="text-center py-2">
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Mesa cerrada</p>
                        </div>
                    )}
                </div>
            )}
            
        </div>
    </div>
)}
{isResModalOpen && (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
        <div className="bg-white rounded-[2.5rem] p-8 max-w-sm w-full shadow-2xl relative animate-in zoom-in-95">
            <div className="flex justify-between items-start mb-6">
                <h3 className="text-xl font-black text-gray-900 uppercase italic tracking-tighter">
                    {resTable?.status === 'reservada' ? 'Detalle Reserva' : 'Nueva Reserva'}: {resTable?.name}
                </h3>
                {resTable?.status === 'reservada' && (
                    <button onClick={() => deleteReservation(resTable.id)} className="p-2 bg-alert/10 text-alert rounded-full hover:bg-alert/10 transition-colors">
                        <Trash2 size={18} />
                    </button>
                )}
            </div>
            
            <div className="space-y-4">
                <div>
                    <label className="text-[9px] font-black text-fresco uppercase ml-2">Nombre del Cliente *</label>
                    <input type="text" placeholder="Ej: Juan Pérez" value={resData.name} onChange={e => setResData({...resData, name: e.target.value})} className="w-full p-4 bg-gray-50 rounded-2xl border-none font-bold text-sm outline-none focus:ring-2 focus:ring-fresco" />
                </div>

                <div className="flex gap-2">
                    <div className="flex-1">
                        <label className="text-[9px] font-black text-gray-400 uppercase ml-2">Fecha</label>
                        <input type="date" value={resData.date} onChange={e => setResData({...resData, date: e.target.value})} className="w-full p-4 bg-gray-50 rounded-2xl border-none font-bold text-sm outline-none" />
                    </div>
                    <div className="w-32">
                        <label className="text-[9px] font-black text-gray-400 uppercase ml-2">Hora</label>
                        <input type="time" value={resData.time} onChange={e => setResData({...resData, time: e.target.value})} className="w-full p-4 bg-gray-50 rounded-2xl border-none font-bold text-sm outline-none" />
                    </div>
                </div>

                <div>
                    <label className="text-[9px] font-black text-fresco uppercase ml-2">Cantidad de Personas *</label>
                    <input type="number" placeholder="Ej: 4" value={resData.guests} onChange={e => setResData({...resData, guests: e.target.value})} className="w-full p-4 bg-gray-50 rounded-2xl border-none font-bold text-sm outline-none" />
                </div>

                <div>
                    <label className="text-[9px] font-black text-gray-400 uppercase ml-2">Notas / Descripción</label>
                    <textarea placeholder="Ej: Traen torta..." value={resData.description} onChange={e => setResData({...resData, description: e.target.value})} className="w-full p-4 bg-gray-50 rounded-2xl border-none font-bold text-sm outline-none h-20 resize-none" />
                </div>
                
                <div className="flex gap-2 pt-4">
                    <button onClick={() => { setIsResModalOpen(false); setResData({ name: '', guests: '', date: '', time: '', description: '' }); }} className="flex-1 py-4 text-[10px] font-black uppercase text-gray-400">Cerrar</button>
                    <button 
                        onClick={saveReservation} 
                        disabled={!resData.name || !resData.guests}
                        className={`flex-[2] py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg transition-all ${(!resData.name || !resData.guests) ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-fresco text-white active:scale-95'}`}
                    >
                        {resTable?.status === 'reservada' ? 'Actualizar' : 'Confirmar Reserva'}
                    </button>
                </div>
            </div>
        </div>
        
    </div>
)}
{showConfirmPaymentModal && (
            <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-300">
                <div className="bg-white rounded-[2.5rem] p-8 max-w-sm w-full shadow-2xl text-center animate-in zoom-in-95 duration-300 border border-white">
                    <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner">
                        <Banknote size={40} strokeWidth={2.5} />
                    </div>
                    
                    <h3 className="text-2xl font-black text-slate-900 uppercase italic tracking-tighter mb-2">
                        ¿Confirmar Cobro?
                    </h3>
                    
                    <p className="text-sm text-slate-500 mb-8 font-medium leading-tight px-4 text-center">
                        Vas a marcar la cuenta de <b>{showConfirmPaymentModal.customer_name}</b> como pagada y la mesa quedará libre.
                    </p>

                    <div className="flex flex-col gap-3">
                  
<button  
    onClick={async () => {
        // SOLUCIÓN ESTRUCTURAL: No solo cambies el status a completado,
        // debes limpiar el payment_status para cerrar el ciclo de vida de la transacción.
        const { error } = await supabase
            .from('orders')
            .update({ 
                status: 'completado',
                payment_status: 'pagado' // O null, según tu esquema
            })
            .eq('id', showConfirmPaymentModal.id);

        if (!error) {
            setShowConfirmPaymentModal(null);
            setSelectedTableForDetail(null);
        }
    }}
    className="w-full py-4 rounded-2xl bg-green-600 hover:bg-green-700 text-white text-xs font-black uppercase tracking-widest shadow-lg shadow-green-600/20 active:scale-[0.98] transition-all"
>
    ¡Sí, Pago Recibido!
</button>
                        
                        <button  
                            onClick={() => setShowConfirmPaymentModal(null)}
                            className="w-full py-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 text-[10px] font-black uppercase tracking-widest transition-colors"
                        >
                            Cancelar
                        </button>
                    </div>
                </div>
            </div>
        )}
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<div className="p-10 flex justify-center"><Loader2 className="animate-spin" /></div>}>
      <OrdersContent />
    </Suspense>
  );
}