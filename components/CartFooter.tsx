'use client';

import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useCart } from '@/context/CartContext';
import { createBrowserClient } from '@supabase/ssr';
import { Send, ShoppingBag, X, ChevronDown, Plus, Minus, Copy, Check, Wallet, Landmark, MessageSquare, Loader2, HelpCircle, CheckCircle2, Zap, User, CreditCard, Clock, MapPin, XCircle, Bell, ChefHat, Bike, Footprints, Calculator } from 'lucide-react';
import OrderTracker from './OrderTracker';
import { displayTableLabel } from '@/lib/tableUtils';
import { clearOrderStorage } from '@/lib/clientOrderStorage';
import { convertCartForMp, totalsMatch, mpErrorMessage, MP_PENDING_KEY, UUID_RE } from '@/lib/mpClientCheckout';
import { pickPaymentMethod, NO_METHODS_MESSAGE } from '@/lib/paymentMethods';
import { orderDisplayTotals, round2 } from '@/lib/orderTotals';
import { subscribeToOrder } from '@/lib/orderPollClient';
import { newOrderId, shouldClearOrder, pickOrderAttempt, type OrderAttempt } from '@/lib/orderPolling';
import {
    fetchGeo, parseReverseGeocode, parseForwardGeocode, avisoDireccionManual, avisoGps, geoPositionErrorMessage,
    gpsPocoPrecisaMessage, isGpsAccurate, canCalculateCost, GEO_MESSAGES, GEOLOCATION_OPTIONS,
    type GeoResult, type ReverseAddress, type ForwardLocation, type UbicacionAviso, type AvisoOpciones,
} from '@/lib/geoResult';
import { shouldRequestQuote, parseQuoteResponse, normalizeStreetForQuote, isQuoteUsable, mpShipping, QUOTE_SAFETY_MARGIN_MS, type MpQuote, type ParsedQuote } from '@/lib/mpQuoteClient';
import { isScheduledDeliveryActive, normalizeDeliveryConfig } from '@/lib/scheduledDelivery';
import { generateSlots, NEXT_DAY_SUFFIX } from '@/lib/deliverySlots';

// Mercado Pago con envío por zonas (etapa 5): con false, Mercado Pago vuelve a ocultarse con envío por
// zonas, exactamente como antes. Es la línea para volver atrás.
const MP_WITH_ZONES = true;
const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);
interface Table {
    id: string;
    name: string;
    reserved: boolean;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function CartFooter({
    phone, deliveryCost, restaurantId, aliasTransferencia, planType, receiveWhatsapp,
    efectivoEnabled = true, transferenciaEnabled = true,
    businessType, restaurantName,
    scheduled_delivery_enabled,
    scheduled_delivery_slots,
    scheduled_delivery_config,
    isAdmin,
    tableIdFromQR = null,
    mesaLabel = null,
    currentShiftId = null,
    // Zonas de delivery
    deliveryZonesEnabled = false,
    deliveryLat = null,
    deliveryLng = null,
    deliveryCity = null,
    deliveryZone1Km = 3,
    deliveryZone1Cost = 0,
    deliveryZone2Km = 7,
    deliveryZone2Cost = 0,
    // Extras del restaurante (con su vínculo product_extras) para "+ Agregar extra"
    availableExtras = [],
}: any) {
    const { cart, updateQuantity, updateExtraQuantity, addExtraToOneUnit, clearCart, total, activeOrderId, setActiveOrderId } = useCart();

    // "+ Agregar extra": renglón con la lista de extras desplegada
    const [extrasOpenFor, setExtrasOpenFor] = useState<string | null>(null);

    // Extras disponibles para un renglón: vinculados a su producto (product_extras),
    // con is_available distinto de false y que el renglón todavía no tenga.
    // Los renglones de variaciones usan id `${productId}-${idx}`.
    const extrasForLine = (item: any) => {
        const itemId = String(item.id);
        return (availableExtras || []).filter((ex: any) =>
            ex.is_available !== false &&
            ex.product_extras?.some((rel: any) => {
                const pid = String(rel.product_id);
                return itemId === pid || itemId.startsWith(`${pid}-`);
            }) &&
            !(item.extrasList || []).some((e: any) => e.id === ex.id)
        );
    };
    
    // --- 1. ESTADOS PRINCIPALES ---
    const [pasoPago, setPasoPago] = useState<'inicio' | 'seleccion' | 'transferencia' | 'espera'>('inicio');
    const [nombreApellidoPago, setNombreApellidoPago] = useState('');
    const [isVisible, setIsVisible] = useState(false); 
    const [isSending, setIsSending] = useState(false);
    const [aviso, setAviso] = useState<string | null>(null); 
    const [avisoError, setAvisoError] = useState(false); // el aviso actual es un error (Llamar al mozo)
    const [callingWaiter, setCallingWaiter] = useState(false);
    const [copied, setCopied] = useState(false);
    const [orderStatus, setOrderStatus] = useState('pendiente');
    const [pagoConfirmado, setPagoConfirmado] = useState(false);
    // Montos y renglones del pedido GUARDADO en orders, para cualquier medio de pago: el
    // seguimiento los muestra tal cual (no recalcula con el carrito ni con la tarifa fija).
    // null hasta que responde syncStatus.
    const [savedOrder, setSavedOrder] = useState<{ total: unknown; delivery_cost: unknown; discount_amount: unknown; items: any[] } | null>(null);
    // Id del pedido en curso (por intento de envío): un reintento con el mismo contenido lo reutiliza
    const orderAttemptRef = useRef<OrderAttempt | null>(null);
    const orderStatusRef = useRef(orderStatus);
    useEffect(() => { orderStatusRef.current = orderStatus; }, [orderStatus]);
    const [showSuccessScreen, setShowSuccessScreen] = useState(false);

    // Seguimiento: aviso flotante del estado (mesa) y pista de "hay más abajo" para celulares chicos.
    const [mesaToastOn, setMesaToastOn] = useState(false);
    useEffect(() => {
        // Se muestra al abrirse el seguimiento (pedido recién enviado) y cada vez que cambia el estado.
        if (!orderStatus || !activeOrderId) return;
        setMesaToastOn(true);
        const t = setTimeout(() => setMesaToastOn(false), 4500);
        return () => clearTimeout(t);
    }, [orderStatus, activeOrderId]);
    const trackRef = useRef<HTMLDivElement | null>(null);
    const [moreBelow, setMoreBelow] = useState(false);
    const hintedRef = useRef(false);
    // Celulares chicos: al abrir el seguimiento, la pantalla baja sola un poco y vuelve (efecto resorte) para mostrar que hay más abajo.
    useEffect(() => {
        const el = trackRef.current;
        if (!el || !moreBelow || hintedRef.current || el.scrollTop > 10) return;
        hintedRef.current = true;
        const dist = Math.min(90, el.scrollHeight - el.clientHeight);
        setTimeout(() => el.scrollTo({ top: dist, behavior: 'smooth' }), 900);
        setTimeout(() => el.scrollTo({ top: 0, behavior: 'smooth' }), 1700);
    }, [moreBelow]);
    const [initializing, setInitializing] = useState(true);
    const [showExitConfirm, setShowExitConfirm] = useState(false);
    // Reemplazá el estado de entregaTipo por este:
// Turnos activos = interruptor del dueño + plan (un local Light con el interruptor activo en la base lo ignora)
const scheduledActive = isScheduledDeliveryActive(scheduled_delivery_enabled, planType, isAdmin);
const [entregaTipo, setEntregaTipo] = useState(scheduledActive ? 'programada' : 'inmediata');
    const [selectedSlot, setSelectedSlot] = useState('');

    // --- 2. FUNCIONES AUXILIARES (DEFINIDAS ARRIBA PARA EVITAR ERRORES) ---
    const formatPrice = (price: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0 }).format(price);

    const handleCopyAlias = async () => {
        if (!aliasTransferencia) return;
        try {
            await navigator.clipboard.writeText(aliasTransferencia);
            setCopied(true);
            setTimeout(() => setCopied(false), 4000);
        } catch (err) {
            const textArea = document.createElement("textarea");
            textArea.value = aliasTransferencia;
            textArea.style.position = 'fixed';
            document.body.appendChild(textArea);
            textArea.focus();
            textArea.select();
            try { document.execCommand('copy'); } finally {
                document.body.removeChild(textArea);
            }
            setCopied(true);
            setTimeout(() => setCopied(false), 4000);
        }
    };
const handleFinalizarTodo = () => {
       window.onbeforeunload = null;
        clearCart(); // Limpia los productos del carrito
        clearOrderStorage(localStorage); // Borra solo las claves del pedido (id, mesa, método), no todo el dominio
        setActiveOrderId(null);
        window.location.reload(); // Refresca para que el sistema empiece de cero
    };
// En CartFooter.tsx -> handleNotificarPagoMesa
const handleNotificarPagoMesa = async (metodo: string) => {
    if (!activeOrderId || isSending) return;
    setIsSending(true);

    try {
        // 🚀 CAMBIO ESTRUCTURAL: No usamos .update(), usamos .rpc()
        const { error } = await supabase.rpc('solicitar_pago_mesa', {
            p_order_id: activeOrderId,
            p_method: metodo,
            p_payer_name: metodo === 'transferencia' ? nombreApellidoPago : nombre
        });

        if (error) throw error;

        setMetodoPago(metodo);
        setPasoPago('espera');

    } catch (error: any) {
        console.error("Error de seguridad/red:", error.message);
        alert("No se pudo procesar la solicitud de pago.");
    } finally {
        setIsSending(false);
    }
};

    // --- 3. DATOS DEL CLIENTE Y FORMULARIO ---
    const [nombre, setNombre] = useState('');
    const [apellido, setApellido] = useState('');
    const [telCliente, setTelCliente] = useState('');
    const [direccionCalle, setDireccionCalle] = useState('');
    const [direccionEntreCalles, setDireccionEntreCalles] = useState('');
    const [aclaraciones, setAclaraciones] = useState('');
    const [metodoPago, setMetodoPago] = useState('efectivo');
    // Para que el temporizador de limpieza lea el valor de ese momento y no el del render que lo creó
    const metodoPagoRef = useRef(metodoPago);
    useEffect(() => { metodoPagoRef.current = metodoPago; }, [metodoPago]);
    const pagoConfirmadoRef = useRef(pagoConfirmado);
    useEffect(() => { pagoConfirmadoRef.current = pagoConfirmado; }, [pagoConfirmado]);

    // --- ZONAS DE DELIVERY ---
    const [clientCoords, setClientCoords] = useState<{lat: number; lng: number} | null>(null);
    // Por qué no se pudo ubicar al cliente (permiso, Google, sin resultados...). Mientras no
    // haya zona válida el envío queda en 'calculating' y el pedido bloqueado.
    const [ubicacionAviso, setUbicacionAviso] = useState<UbicacionAviso | null>(null);
    const [detectingLocation, setDetectingLocation] = useState(false);

    // --- COTIZACIÓN DE ENVÍO PARA MERCADO PAGO (etapa 5, todavía sin mostrarse) ---
    // La pide el servidor (POST /api/checkout/mp/quote) apenas el navegador calculó una zona válida y
    // solo si Mercado Pago está disponible. Un solo pedido por dirección: con error no se vuelve a pedir
    // hasta que cambie la dirección o el método de entrega.
    const [mpQuote, setMpQuote] = useState<MpQuote | null>(null);
    // expired: venció sin cambiar la dirección; se guarda para seguir mostrando su precio y se recotiza al pagar
    const [quoteStatus, setQuoteStatus] = useState<'idle' | 'loading' | 'ok' | 'error' | 'expired'>('idle');
    const [quoteError, setQuoteError] = useState<{ code: string; message: string; retryAfterSeconds?: number } | null>(null);

    // --- 4. MÉTODO DE ENVÍO Y MESA (CON MEMORIA PARA EL REFRESCO) ---
    const [metodoEnvio, setMetodoEnvio] = useState(tableIdFromQR ? 'mesa' : 'delivery');
    useEffect(() => {
        const el = trackRef.current;
        if (!el) { setMoreBelow(false); hintedRef.current = false; return; }
        const check = () => setMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
        check();
        el.addEventListener('scroll', check);
        const ro = new ResizeObserver(check);
        ro.observe(el);
        Array.from(el.children).forEach((c) => ro.observe(c));
        const t = setTimeout(check, 700);
        return () => { el.removeEventListener('scroll', check); ro.disconnect(); clearTimeout(t); };
    // El seguimiento aparece recién al enviar el pedido (activeOrderId / isVisible): hay que volver a medir entonces.
    }, [showSuccessScreen, orderStatus, metodoEnvio, activeOrderId, isVisible]);
    const [nroMesa, setNroMesa] = useState(mesaLabel || '')
    const [availableTables, setAvailableTables] = useState<Table[]>([]);

    // --- MERCADO PAGO (checkout online) ---
    // La disponibilidad la decide el SERVIDOR (lanzamiento, plan, credenciales): acá solo se pregunta.
    const [mpAvailable, setMpAvailable] = useState(false);
    const [mpError, setMpError] = useState('');
    const [mpLoaded, setMpLoaded] = useState(false); // ya se consultó /available (o no hace falta)
    useEffect(() => {
        if (!restaurantId || planType === 'light') { setMpAvailable(false); setMpLoaded(true); return; }
        let cancelled = false;
        fetch(`/api/checkout/mp/available?rid=${encodeURIComponent(restaurantId)}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => { if (!cancelled) setMpAvailable(d?.available === true); })
            .catch(() => { if (!cancelled) setMpAvailable(false); })
            .finally(() => { if (!cancelled) setMpLoaded(true); });
        return () => { cancelled = true; };
    }, [restaurantId, planType]);

    // Se oculta con: mesa, entrega programada o un carrito que no se puede convertir (combo). Con
    // envío por zonas, solo aparece con una cotización del servidor para la dirección (MP_WITH_ZONES).
    const mpCart = convertCartForMp(cart);
    const mpBase = mpAvailable && !tableIdFromQR && metodoEnvio !== 'mesa' && entregaTipo !== 'programada' && mpCart.ok;
    const zonesDelivery = metodoEnvio === 'delivery' && !!deliveryZonesEnabled;
    // Con envío por zonas, Mercado Pago necesita una cotización del servidor para esta dirección. Si
    // venció sin que cambie la dirección (o se está recotizando al pagar), sigue visible con su precio:
    // si no, la preselección cambiaría el medio de pago a mitad del pago.
    const quoteUsable = isQuoteUsable(mpQuote, direccionCalle, Date.now());
    const quoteRenewable = (quoteStatus === 'expired' || quoteStatus === 'loading') && !!mpQuote && mpQuote.address === normalizeStreetForQuote(direccionCalle);
    const mpVisible = MP_WITH_ZONES
        ? mpBase && (!zonesDelivery || quoteUsable || quoteRenewable)
        : mpBase && !zonesDelivery;
    // Cotizando: Mercado Pago aparece desactivado. Error: no aparece y se explica por qué.
    const mpQuoting = MP_WITH_ZONES && mpBase && zonesDelivery && quoteStatus === 'loading';
    const mpQuoteFailed = MP_WITH_ZONES && mpBase && zonesDelivery && quoteStatus === 'error' && !!quoteError;
    // Preselección: se mantiene el medio elegido si sigue disponible; si no, el primero
    // disponible (con uno solo, queda preseleccionado). Con un pedido activo, metodoPago
    // viene de la base y no se toca.
    useEffect(() => {
        if (activeOrderId) return;
        const next = pickPaymentMethod(metodoPago, {
            efectivo: !!efectivoEnabled,
            transferencia: !!transferenciaEnabled,
            mercadopago: mpVisible,
        });
        if (next && next !== metodoPago) setMetodoPago(next);
    }, [metodoPago, efectivoEnabled, transferenciaEnabled, mpVisible, activeOrderId]);
    useEffect(() => { if (!mpVisible) setMpError(''); }, [mpVisible]);

    // Token de request: cada intento de geocode (click en "Buscar costo de envío" o GPS) incrementa
    // esto y captura su propio valor. Si al resolver ya no coincide con el valor global, la
    // respuesta es vieja y se descarta — evita que una respuesta tardía pise una más nueva.
    const geocodeRequestId = useRef(0);
    // Igual que geocodeRequestId, para los pedidos de cotización
    const quoteRequestId = useRef(0);
    // Cuando el flujo GPS reescribe direccionCalle vía reverse-geocode, marcamos esto para que
    // el efecto de abajo no lo interprete como "el usuario editó la dirección" y no invalide
    // el resultado (ya correcto) que acaba de traer el GPS.
    const skipNextAutoGeocode = useRef(false);

    // El geocode ya NO se dispara solo (evitaba mostrar "no llegamos" o un costo de envío
    // mientras el cliente todavía está escribiendo, o con direcciones incompletas). Este
    // efecto solo invalida el resultado anterior cuando el cliente edita la dirección, para
    // que no quede un costo/zona desactualizado en pantalla — el cálculo real ocurre al
    // apretar "Buscar costo de envío" (o el flujo GPS).
    useEffect(() => {
        // La cotización es de una dirección y un método: cualquier cambio la descarta (también
        // cuando el GPS reescribe la dirección) y permite pedir otra.
        quoteRequestId.current++;
        setMpQuote(null);
        setQuoteStatus('idle');
        setQuoteError(null);

        if (skipNextAutoGeocode.current) {
            skipNextAutoGeocode.current = false;
            return;
        }

        // Editar la dirección o cambiar el método descarta el aviso anterior
        setUbicacionAviso(null);

        if (metodoEnvio !== 'delivery' || !deliveryZonesEnabled) return;

        setClientCoords(null);
    }, [direccionCalle, metodoEnvio, deliveryZonesEnabled]);

    // 🔄 Si el parámetro ?mesa= llega después del primer render, forzamos metodoEnvio a 'mesa'
    useEffect(() => {
        if (tableIdFromQR) {
            setMetodoEnvio('mesa');
        }
    }, [tableIdFromQR]);

    // 🔄 mesaLabel llega async (query a Supabase); sincronizamos nroMesa cuando resuelve
    useEffect(() => {
        if (mesaLabel) {
            setNroMesa(mesaLabel);
        }
    }, [mesaLabel]);

    // 🛡️ Si entramos por QR de mesa, descartar activeOrderId de un pedido que no era de mesa
    useEffect(() => {
        if (tableIdFromQR && activeOrderId) {
            const savedMetodoEnvio = localStorage.getItem('metodoEnvio');
            if (savedMetodoEnvio !== 'mesa') {
                setActiveOrderId(null);
            }
        }
        setInitializing(false);
    }, [tableIdFromQR, activeOrderId]);

    // --- 5. LÓGICA DE CUPONES ---
    const [couponCode, setCouponCode] = useState("");
    const [appliedCoupon, setAppliedCoupon] = useState<any>(null);
    const [isValidating, setIsValidating] = useState(false);
    const [couponError, setCouponError] = useState("");

    // --- REGLAS DE DESCUENTO AUTOMÁTICO (envío gratis / % / efectivo) ---
    const [discountRules, setDiscountRules] = useState<any[]>([]);

    useEffect(() => {
        if (!restaurantId) return;
        // Las reglas las sirve el servidor (la tabla es privada desde docs/sql/19): son las mismas que aplica al
        // crear el pedido, así que el total que ve el cliente coincide con el que calcula el servidor.
        const loadDiscountRules = async () => {
            try {
                const res = await fetch(`/api/public/discount-rules?rid=${encodeURIComponent(restaurantId)}`);
                const json = res.ok ? await res.json() : null;
                setDiscountRules(Array.isArray(json?.rules) ? json.rules : []);
            } catch {
                setDiscountRules([]);
            }
        };
        loadDiscountRules();
    }, [restaurantId]);

    const applyCoupon = async () => {
        if (!couponCode) return;
        setIsValidating(true);
        setCouponError("");
        // Se valida en el servidor: la tabla de cupones ya no es pública (nadie puede listar los códigos de un local)
        try {
            const res = await fetch("/api/public/coupon", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ rid: restaurantId, code: couponCode }),
            });
            const json = await res.json().catch(() => ({}));
            if (res.ok && json?.ok && json.coupon) { setAppliedCoupon(json.coupon); setCouponError(""); }
            else {
                setAppliedCoupon(null);
                setCouponError(
                    res.status === 429 ? "Demasiados intentos. Probá de nuevo en unos minutos."
                    : json?.reason === "not_started" ? "Este cupón aún no está activo."
                    : json?.reason === "expired" ? "Este cupón ha expirado."
                    : "Cupón no válido."
                );
            }
        } catch {
            setAppliedCoupon(null);
            setCouponError("No se pudo validar el cupón. Revisá la conexión.");
        }
        setIsValidating(false);
    };

    useEffect(() => {
        if (cart.length === 0) setIsVisible(false);
    }, [cart.length]);
// 🧠 Recuperar datos de mesa/envio al refrescar si hay un pedido activo
    // El QR (tableIdFromQR) manda siempre: si existe, este efecto no toca nada (lo maneja el efecto de arriba)
    useEffect(() => {
        if (tableIdFromQR) return;
        if (activeOrderId) {
            const savedEnvio = localStorage.getItem('metodoEnvio');
            const savedMesa = localStorage.getItem('nroMesa');

            if (savedEnvio) {
                setMetodoEnvio(savedEnvio);
            }
            if (savedMesa) setNroMesa(savedMesa);
        }
    }, [activeOrderId, tableIdFromQR]);
   useEffect(() => {
       if (activeOrderId && !isVisible) {
           const isMesa = metodoEnvio === 'mesa';
           
           // Lógica para planes básicos (15 min)
           if (planType !== 'go' && planType !== 'plus') {
                const timer = setTimeout(() => { clearCart(); setActiveOrderId(null); }, 15 * 60 * 1000); 
                return () => clearTimeout(timer);
            }

            // 🚀 LÓGICA DE CIERRE INTELIGENTE
            // Si es mesa: solo habilitamos el timer de 5 min si ya se pagó (completado) o canceló.
            // Si es delivery/retiro: mantenemos tu lógica de "entregado" para limpiar.
            const estadosFinales = isMesa ? ['completado', 'cancelado'] : ['entregado', 'completado', 'cancelado'];

            if (estadosFinales.includes(orderStatusRef.current)) {
                // A los 5 minutos se limpia, salvo que sea una transferencia / Mercado Pago todavía sin
                // confirmar: entonces se vuelve a mirar cada minuto, hasta un tope de 30 minutos
                const startedAt = Date.now();
                let timer: ReturnType<typeof setTimeout>;
                const tryClear = () => {
                    const due = shouldClearOrder({
                        status: orderStatusRef.current,
                        orderType: metodoEnvio,
                        paymentMethod: metodoPagoRef.current,
                        pagoConfirmado: pagoConfirmadoRef.current,
                    }, Date.now() - startedAt);
                    if (due) {
                        clearCart();
                        setActiveOrderId(null);
                        localStorage.removeItem("activeOrderId"); // Limpieza total
                    } else {
                        timer = setTimeout(tryClear, 60 * 1000);
                    }
                };
                timer = setTimeout(tryClear, 5 * 60 * 1000);
                return () => clearTimeout(timer);
            }
        }
    }, [activeOrderId, planType, metodoEnvio]);

useEffect(() => {
    // Otro pedido (o ninguno): no mostrar los montos del anterior mientras llega el nuevo
    setSavedOrder(null);
    if (!activeOrderId) return;

    // Una sola consulta periódica a /api/public/order/<id> (cada 5 s mientras el estado no sea
    // final; la comparte OrderTracker). Reemplaza al SELECT inicial, al canal Realtime y a la
    // resincronización manual: al volver a la pestaña se consulta enseguida.
    let first = true;
    return subscribeToOrder(activeOrderId, (data) => {
        if (first) {
            first = false;
            // Primera respuesta: lo que antes cargaba syncStatus
            setMetodoPago(data.payment_method as string);
            if (data.payment_method === 'mercadopago') {
                if (data.order_type === 'delivery' || data.order_type === 'retiro') {
                    setMetodoEnvio(data.order_type);
                    localStorage.setItem('metodoEnvio', data.order_type);
                }
            }
        }

        // Total, envío, descuento y renglones guardados (con descuentos y zona reales). En cada respuesta, no solo
        // en la primera: si el local agrega un producto a la mesa (panel o app), el cliente lo ve sin recargar.
        setSavedOrder({
            total: data.total,
            delivery_cost: data.delivery_cost,
            discount_amount: data.discount_amount,
            items: Array.isArray(data.items) ? data.items : [],
        });

        // Cada respuesta: lo que antes llegaba por Realtime
        setOrderStatus(data.status);
        setPagoConfirmado(!!data.pago_confirmado);

        // LÓGICA ESTRUCTURAL: Si la DB dice que está esperando confirmación,
        // forzamos la UI al paso de espera. Esto sobrevive a F5 (refrescos).
        if (data.payment_status === 'esperando_confirmacion' || data.status === 'completado') {
            setPasoPago('espera');
        }
    });
}, [activeOrderId]);
useEffect(() => {
        if (metodoEnvio === 'mesa' && restaurantId) {
            let cancelled = false;
            const getTables = async () => {
                // Agregamos un log para ver en la consola si el ID está llegando al celu
                console.log("📡 Buscando mesas para el local:", restaurantId);

                // Las mesas las da el servidor (GET /api/public/tables): { id, name, reserved }, ya ordenadas por nombre
                try {
                    const res = await fetch('/api/public/tables?restaurant=' + encodeURIComponent(restaurantId), { cache: 'no-store' });
                    if (!res.ok) throw new Error('HTTP ' + res.status);
                    const body = await res.json();
                    if (cancelled) return;
                    console.log("✅ Mesas recibidas:", body?.tables);
                    setAvailableTables(Array.isArray(body?.tables) ? body.tables : []);
                } catch (e: any) {
                    console.error("❌ Error al pedir las mesas:", e?.message);
                }
            };
            
            // Le damos 100ms para asegurar que el restaurantId esté cargado
            const timer = setTimeout(() => getTables(), 100);
            return () => {
                cancelled = true;
                clearTimeout(timer);
            };
        }
    }, [metodoEnvio, restaurantId]);

    // Zona según el navegador. Va antes de los return tempranos de abajo porque la usa el efecto de la
    // cotización (los hooks no pueden quedar después de un return condicional).
    const zoneStatus = (() => {
      if (metodoEnvio !== 'delivery') return null;
      if (!deliveryZonesEnabled) return 'flat';
      if (!clientCoords || deliveryLat == null || deliveryLng == null) return 'calculating';
      const dist = haversineKm(clientCoords.lat, clientCoords.lng, deliveryLat, deliveryLng);
      if (dist <= deliveryZone1Km) return 'zone1';
      if (dist <= deliveryZone2Km) return 'zone2';
      return 'outside';
    })();

    // Pide una cotización al servidor para la dirección actual y la guarda. null = la respuesta llegó
    // tarde (cambió la dirección o el método mientras tanto) y se descartó.
    const requestQuote = async (): Promise<(ParsedQuote & { address?: string }) | null> => {
        if (!restaurantId) return null;
        const myRequestId = ++quoteRequestId.current;
        const address = normalizeStreetForQuote(direccionCalle);
        // Lo que se manda: la calle tal cual (sin "(entre …)"); el servidor la normaliza igual
        const street = direccionCalle.replace(/\s*\(\s*entre\b.*$/i, '').trim();
        setQuoteStatus('loading');
        let status = 0;
        let json: unknown = null;
        let retryAfter: string | null = null;
        try {
            const res = await fetch('/api/checkout/mp/quote', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ restaurant_id: restaurantId, address: street }),
            });
            status = res.status;
            retryAfter = res.headers.get('Retry-After');
            json = await res.json().catch(() => null);
        } catch {
            status = 0;
        }
        if (myRequestId !== quoteRequestId.current) return null; // respuesta vieja
        const parsed = parseQuoteResponse(status, json, retryAfter);
        if (parsed.ok) {
            setMpQuote({ ...parsed.quote, address });
            setQuoteStatus('ok');
            setQuoteError(null);
            return { ...parsed, address };
        }
        setMpQuote(null);
        setQuoteStatus('error');
        setQuoteError({ code: parsed.code, message: parsed.message, retryAfterSeconds: parsed.retryAfterSeconds });
        return parsed;
    };

    // Una sola cotización por dirección y método (opción B): no se recotiza sola al vencer ni tras un error.
    useEffect(() => {
        if (quoteStatus !== 'idle') return;
        if (!shouldRequestQuote({ metodoEnvio, deliveryZonesEnabled: !!deliveryZonesEnabled, mpAvailable, zoneStatus, direccionCalle, currentQuote: mpQuote, now: Date.now() })) return;
        void requestQuote();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- requestQuote se arma en cada render con el mismo estado
    }, [quoteStatus, restaurantId, metodoEnvio, deliveryZonesEnabled, mpAvailable, zoneStatus, direccionCalle, mpQuote]);

    // Al dejar de servir (60 s antes de vencer, el margen de isQuoteUsable) queda como vencida: NO se
    // pide otra sola; se recotiza al tocar "Pagar con Mercado Pago".
    useEffect(() => {
        if (!mpQuote || quoteStatus !== 'ok') return;
        const ms = Math.max(0, mpQuote.expiresAt - QUOTE_SAFETY_MARGIN_MS - Date.now());
        const timer = setTimeout(() => setQuoteStatus('expired'), ms);
        return () => clearTimeout(timer);
    }, [mpQuote, quoteStatus]);

if (initializing) return <div className="hidden" />;

if (activeOrderId && !isVisible) {
    if (planType === 'go' || planType === 'plus') {
        const isMesa = metodoEnvio === 'mesa';
        
        const tableStatusText: any = {
            'pendiente': 'El local está revisando tu pedido',
            'en_proceso': 'Tu pedido está siendo preparado',
            'entregado': 'Tu pedido fue entregado en tu mesa',
            'completado': 'Gracias por tu visita',
        };

const showWaiterError = (message: string) => {
    setAvisoError(true);
    setAviso(message);
    setTimeout(() => { setAviso(null); setAvisoError(false); }, 5000);
};

// "Llamar al mozo": el servidor deduce la mesa del pedido (POST /api/public/table/call), el navegador
// ya no escribe en `tables`. Solo se muestra el aviso de éxito si el servidor confirma { ok: true }.
const handleCallWaiter = async () => {
    if (callingWaiter) return;
    // Sin un pedido enviado no hay mesa a la que avisar
    if (!activeOrderId || !UUID_RE.test(activeOrderId)) {
        showWaiterError("Primero enviá tu pedido para poder llamar al mozo");
        return;
    }

    setCallingWaiter(true);
    try {
        const res = await fetch('/api/public/table/call', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order_id: activeOrderId }),
        });
        const body = await res.json().catch(() => null);
        if (res.status === 429) {
            showWaiterError("Ya avisamos al mozo, esperá un momento");
            return;
        }
        if (!res.ok || body?.ok !== true) throw new Error('HTTP ' + res.status);

        setAvisoError(false);
        setAviso("El mozo fue notificado");
        setTimeout(() => setAviso(null), 3000);
    } catch (e: any) {
        console.error("Error al llamar al mozo:", e?.message);
        showWaiterError("No pudimos avisar al mozo, probá de nuevo o llamalo en persona");
    } finally {
        setCallingWaiter(false);
    }
};

        // Resumen del seguimiento: montos del pedido guardado (orderDisplayTotals). null mientras
        // no respondió syncStatus: se muestra "…", nunca números calculados con el carrito.
        const savedTotals = orderDisplayTotals(savedOrder);
        const summaryItems = savedOrder ? savedOrder.items : cart;

        const trackingActiveStep =
            orderStatus === 'recibido'   ? 1 :
            orderStatus === 'en_proceso' ? 2 :
            orderStatus === 'en_camino'  ? 3 :
            orderStatus === 'entregado'  ? 4 :
            orderStatus === 'completado' ? 4 : 0;

        const trackingBadge = ({
            pendiente:  { cls: 'bg-brasa/10 text-brasa',   label: 'Confirmando...' },
            recibido:   { cls: 'bg-[#E8F7F1] text-[#17A06D]', label: 'Pedido recibido' },
            en_proceso: { cls: 'bg-orange-100 text-orange-700', label: 'Preparando tu pedido' },
            en_camino:  { cls: 'bg-[#E8F7F1] text-[#17A06D]',     label: metodoEnvio === 'retiro' ? 'Listo para retirar 🏪' : 'En camino 🛵' },
            entregado:  { cls: 'bg-[#E8F7F1] text-[#17A06D]',     label: 'Entregado ✅' },
            completado: { cls: 'bg-green-100 text-green-700',   label: 'Completado' },
            cancelado:  { cls: 'bg-alert/10 text-alert',       label: 'Pedido cancelado ❌' },
        } as any)[orderStatus] ?? { cls: 'bg-brasa/10 text-brasa', label: 'Confirmando...' };

        const trackingSteps: { label: string; icon: any }[] = metodoEnvio === 'delivery'
            ? [{ label: 'Pedido', icon: ShoppingBag }, { label: 'Recibido', icon: Check }, { label: 'Preparando', icon: ChefHat }, { label: 'En camino', icon: Bike }, { label: 'Entregado', icon: CheckCircle2 }]
            : [{ label: 'Pedido', icon: ShoppingBag }, { label: 'Recibido', icon: Check }, { label: 'Preparando', icon: ChefHat }, { label: 'Listo', icon: Bell }, { label: 'Retirado', icon: CheckCircle2 }];

        const mesaTrackingStep =
            orderStatus === 'recibido'   ? 1 :
            orderStatus === 'en_proceso' ? 2 :
            orderStatus === 'en_camino'  ? 3 :
            orderStatus === 'entregado'  ? 3 :
            orderStatus === 'completado' ? 3 : 0;

        const mesaBadge = ({
            pendiente:  { cls: 'bg-brasa/10 text-brasa',   label: 'Confirmando...' },
            recibido:   { cls: 'bg-[#E8F7F1] text-[#17A06D]', label: 'Pedido confirmado ✅' },
            en_proceso: { cls: 'bg-orange-100 text-orange-700', label: 'Cocinando 🔥' },
            en_camino:  { cls: 'bg-[#E8F7F1] text-[#17A06D]',     label: '¡Tu plato está listo! Enseguida lo llevamos a tu mesa 🍽️' },
            entregado:  { cls: 'bg-green-100 text-green-700',   label: 'Entregado en mesa' },
            completado: { cls: 'bg-green-100 text-green-700',   label: 'Gracias por tu visita' },
            cancelado:  { cls: 'bg-alert/10 text-alert',       label: 'Pedido cancelado ❌' },
        } as any)[orderStatus] ?? { cls: 'bg-brasa/10 text-brasa', label: 'Confirmando...' };

        const mesaTrackingSteps: { label: string; icon: any }[] = [
            { label: 'Pedido', icon: ShoppingBag },
            { label: 'Confirmado', icon: Check },
            { label: 'Cocinando', icon: ChefHat },
            { label: 'Entregado', icon: CheckCircle2 },
        ];

        return (
            <>
            {aviso && (
                <div className="fixed top-10 inset-x-0 z-[3000] flex justify-center pointer-events-none px-4">
                    <div className="bg-black text-white px-6 py-3 rounded-full shadow-2xl flex items-center gap-2 border border-white/10 animate-in fade-in zoom-in duration-300 max-w-[90vw]">
                        {avisoError
                            ? <X size={16} className="text-red-400 shrink-0" />
                            : <Check size={16} className="text-green-500 shrink-0" />}
                        <span className={avisoError ? "font-bold text-xs tracking-wide text-left" : "font-bold text-xs uppercase tracking-widest truncate"}>{aviso}</span>
                    </div>
                </div>
            )}
            <div className="fixed inset-0 z-[120] bg-gray-100/50 backdrop-blur-sm flex items-end md:items-center justify-center sm:p-4 text-center">
                <div className="w-full h-[94dvh] max-h-[100dvh] md:h-auto md:max-h-[calc(100dvh-2rem)] md:max-w-md min-h-0 bg-slate-100 rounded-t-[2.5rem] md:rounded-[2.5rem] shadow-2xl relative overflow-hidden flex flex-col animate-in slide-in-from-bottom-10">
                    <button
                        onClick={() => {
                            if (orderStatus === 'entregado' || orderStatus === 'completado' || orderStatus === 'cancelado') {
                                if (orderStatus === 'completado') { handleFinalizarTodo(); }
                                else { clearCart(); setActiveOrderId(null); localStorage.removeItem("activeOrderId"); }
                            } else {
                                setShowExitConfirm(true);
                            }
                        }}
                        className="absolute top-6 right-6 p-2 bg-white border border-slate-200 rounded-full hover:bg-slate-50 z-[135] shadow-sm animate-in fade-in"
                    >
                        <X size={20} className="text-slate-600" />
                    </button>

                    {showExitConfirm && (
                        <div className="absolute inset-0 z-[140] bg-black/50 flex items-center justify-center p-6">
                            <div className="bg-white rounded-[24px] p-6 shadow-2xl w-full max-w-sm animate-in zoom-in duration-200">
                                <p className="text-sm font-black text-gray-800 text-center mb-6 leading-snug">
                                    ¿Seguro que querés salir? Perderás el seguimiento de tu pedido.
                                </p>
                                <div className="flex flex-col gap-3">
                                    <button
                                        onClick={() => setShowExitConfirm(false)}
                                        className="w-full bg-green-700 text-white py-4 rounded-[18px] font-black uppercase text-[10px] tracking-widest"
                                    >
                                        Quedarme
                                    </button>
                                    <button
                                        onClick={() => { clearCart(); setActiveOrderId(null); localStorage.removeItem("activeOrderId"); }}
                                        className="w-full bg-gray-100 text-gray-600 py-4 rounded-[18px] font-black uppercase text-[10px] tracking-widest"
                                    >
                                        Salir igual
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    <div ref={trackRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar px-6 pt-4">
                        {/* Aviso flotante del estado (mesa) */}
                        {isMesa && mesaToastOn && typeof document !== 'undefined' && createPortal(
                            <div className="fixed top-4 inset-x-0 z-[3500] flex justify-center pointer-events-none px-4">
                                <style>{`@keyframes snappyToast{0%{opacity:0;transform:translateY(-16px)}8%{opacity:1;transform:translateY(0)}88%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(-10px)}}`}</style>
                                <div className="bg-fresco text-white rounded-2xl px-5 py-3 shadow-2xl text-left max-w-sm" style={{ animation: 'snappyToast 4.5s ease forwards' }}>
                                    <p className="text-[10px] font-black uppercase tracking-widest leading-none mb-1 opacity-80">{displayTableLabel(nroMesa)}</p>
                                    <h4 className="text-sm font-black leading-tight">{tableStatusText[orderStatus] || 'Procesando...'}</h4>
                                </div>
                            </div>,
                            document.body
                        )}

                        {/* HERO IMAGE según método */}
                        {/* El contenedor ocupa todo el ancho del modal (compensa el padding) y centra la ilustración */}
                        <div className={`-mx-6 mb-2 flex justify-center ${metodoEnvio === 'delivery' ? '-mt-2' : ''}`}>
                            <img
                              src={metodoEnvio === 'delivery' ? '/delivery-hero.png' : metodoEnvio === 'retiro' ? '/retiro-hero.png' : '/mesa-hero.png'}
                              alt=""
                              className={
                                metodoEnvio === 'retiro'
                                  ? 'w-full h-[34vh] min-h-[190px] max-h-[330px] object-contain object-bottom'
                                  : metodoEnvio === 'delivery'
                                  ? 'w-[75%] h-[31vh] min-h-[185px] max-h-[310px] object-cover object-top'
                                  : 'w-full h-[36vh] min-h-[210px] max-h-[380px] object-cover object-top'
                              }
                            />
                        </div>

                        {/* OrderTracker oculto — mantiene canal Supabase Realtime activo */}
                        <div className="hidden">
                            <OrderTracker
                                orderId={activeOrderId}
                                restaurantPhone={phone}
                                businessType={metodoEnvio}
                                paymentMethodProp={metodoPago}
                                aliasTransferenciaProp={aliasTransferencia}
                                onStatusChange={(s: string) => setOrderStatus(s)}
                            />
                        </div>

                        {/* TRACKER VISUAL + RESUMEN (solo delivery/retiro) */}
                        {!isMesa && (
                            <div className="bg-white rounded-[24px] p-5 shadow-sm border border-slate-100 mb-4" style={{ marginTop: metodoEnvio === 'delivery' ? '0.25rem' : '-2.25rem', position: 'relative', zIndex: 10 }}>
                                {/* Badge de estado */}
                                <div className="flex justify-center mb-3">
                                    <span className={`px-4 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wide ${trackingBadge.cls}`}>
                                        {trackingBadge.label}
                                    </span>
                                </div>

                                {orderStatus === 'cancelado' && (
                                    <p className="text-[11px] text-alert font-bold text-center mb-5 px-2">
                                        Si creés que hubo un error, comunicate con el local.
                                    </p>
                                )}

                                {/* Tracker horizontal */}
                                <div className="flex items-start w-full px-1 mb-5">
                                    {trackingSteps.flatMap((step, i) => {
                                        const isCompleted = i < trackingActiveStep;
                                        const isActive    = i === trackingActiveStep;
                                        const Icon = step.icon;
                                        const items: React.ReactNode[] = [
                                            <div key={`step-${i}`} className="flex flex-col items-center">
                                                <div className={`w-9 h-9 rounded-full flex items-center justify-center ${isCompleted || isActive ? 'bg-green-600' : 'bg-slate-100'}`}>
                                                    {isCompleted
                                                        ? <Check size={14} className="text-white" />
                                                        : <Icon size={14} className={isActive ? 'text-white' : 'text-slate-300'} />
                                                    }
                                                </div>
                                                <span className={`text-[9px] font-bold mt-1 text-center leading-tight max-w-[44px] ${i > trackingActiveStep ? 'text-slate-300' : 'text-gray-600'}`}>
                                                    {step.label}
                                                </span>
                                            </div>
                                        ];
                                        if (i < trackingSteps.length - 1) {
                                            items.push(
                                                <div key={`line-${i}`} className={`flex-1 h-0.5 mt-[18px] ${isCompleted ? 'bg-green-600' : 'bg-slate-200'}`} />
                                            );
                                        }
                                        return items;
                                    })}
                                </div>

                                {/* Card de transferencia */}
                                {metodoPago === 'transferencia' && !['cancelado', 'completado'].includes(orderStatus) && (
                                    <div className="bg-brasa/10 border border-brasa/20 rounded-[16px] p-4 mb-4">
                                        {pagoConfirmado ? (
                                            <p className="text-brasa font-black text-[13px] text-center py-1">
                                                ✓ Pago recibido. Ya estamos preparando tu pedido.
                                            </p>
                                        ) : (
                                            <>
                                                <p className="text-brasa font-black text-[13px] mb-3">Pago por transferencia</p>
                                                <div
                                                    onClick={handleCopyAlias}
                                                    className={`flex justify-between items-center cursor-pointer p-3 rounded-[12px] transition-all border-2 ${copied ? 'bg-green-600 border-green-600' : 'bg-[#F0FAF6] border-[#B8E8D4] active:scale-95'}`}
                                                >
                                                    <div className={copied ? 'text-white' : 'text-ink'}>
                                                        <p className="text-[9px] font-black opacity-80 uppercase leading-none mb-1">
                                                            {copied ? '¡COPIADO!' : 'TOCÁ PARA COPIAR ALIAS'}
                                                        </p>
                                                        <p className="text-sm font-black">{aliasTransferencia}</p>
                                                    </div>
                                                    {copied ? <Check size={18} className="text-white shrink-0" /> : <Copy size={18} className="text-fresco shrink-0" />}
                                                </div>
                                                <p className="text-[11px] text-brasa text-center mt-2 leading-snug">
                                                    Envianos el comprobante por WhatsApp o esperá a que confirmemos el ingreso manualmente.
                                                </p>
                                                <button
                                                    onClick={() => window.open(`whatsapp://send?phone=${String(phone).replace(/\D/g, '')}`)}
                                                    className="w-full bg-green-600 text-white rounded-[12px] py-2 text-[12px] font-black mt-3 flex items-center justify-center gap-2"
                                                >
                                                    <MessageSquare size={14} /> Enviar comprobante por WhatsApp
                                                </button>
                                            </>
                                        )}
                                    </div>
                                )}

                                {/* Pago online con Mercado Pago */}
                                {metodoPago === 'mercadopago' && pagoConfirmado && orderStatus !== 'cancelado' && (
                                    <div className="bg-[#E6F6FD] border border-[#B3E2F7] rounded-[16px] p-4 mb-4">
                                        <p className="text-[#007EB5] font-black text-[13px] text-center py-1">
                                            Pagado con Mercado Pago ✓
                                        </p>
                                    </div>
                                )}

                                {/* Separador + Resumen del pedido */}
                                <div className="border-t border-slate-100 my-3" />
                                <div className="space-y-2">
                                    {summaryItems.map((item: any, idx: number) => (
                                        <div key={item.uniqueId ?? idx} className="flex justify-between text-[13px] text-slate-600">
                                            <span>{item.quantity}x {item.name}</span>
                                            <span>{formatPrice((item.price + (item.extrasList || []).reduce((a: number, b: any) => a + b.price * b.quantity, 0)) * item.quantity)}</span>
                                        </div>
                                    ))}
                                    {savedTotals && savedTotals.envio > 0 && (
                                        <div className="flex justify-between text-[13px] text-slate-600">
                                            <span>Envío</span>
                                            <span>{formatPrice(savedTotals.envio)}</span>
                                        </div>
                                    )}
                                    {savedTotals && savedTotals.descuento > 0 && (
                                        <div className="flex justify-between text-[13px] text-green-600">
                                            <span>Descuento</span>
                                            <span>-{formatPrice(savedTotals.descuento)}</span>
                                        </div>
                                    )}
                                    <div className="flex justify-between font-black text-[15px] pt-2 border-t border-slate-100">
                                        <span>Total</span>
                                        <span className="text-green-700">{savedTotals ? formatPrice(savedTotals.total) : '…'}</span>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* TRACKER VISUAL + RESUMEN (solo mesa) */}
                        {isMesa && (
                            <div className="bg-white rounded-[24px] p-5 shadow-sm border border-slate-100 mb-4" style={{ marginTop: '-1rem', position: 'relative', zIndex: 10 }}>
                                {/* Badge de estado */}
                                <div className="flex justify-center mb-3">
                                    <span className={`px-4 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wide text-center ${mesaBadge.cls}`}>
                                        {mesaBadge.label}
                                    </span>
                                </div>

                                {orderStatus === 'cancelado' && (
                                    <p className="text-[11px] text-alert font-bold text-center mb-5 px-2">
                                        Si creés que hubo un error, comunicate con el local.
                                    </p>
                                )}

                                {/* Tracker horizontal 4 pasos */}
                                <div className="flex items-start w-full px-1 mb-5">
                                    {mesaTrackingSteps.flatMap((step, i) => {
                                        const isCompleted = i < mesaTrackingStep;
                                        const isActive    = i === mesaTrackingStep;
                                        const Icon = step.icon;
                                        const items: React.ReactNode[] = [
                                            <div key={`mstep-${i}`} className="flex flex-col items-center">
                                                <div className={`w-9 h-9 rounded-full flex items-center justify-center ${isCompleted || isActive ? 'bg-green-600' : 'bg-slate-100'}`}>
                                                    {isCompleted
                                                        ? <Check size={14} className="text-white" />
                                                        : <Icon size={14} className={isActive ? 'text-white' : 'text-slate-300'} />
                                                    }
                                                </div>
                                                <span className={`text-[9px] font-bold mt-1 text-center leading-tight max-w-[44px] ${i > mesaTrackingStep ? 'text-slate-300' : 'text-gray-600'}`}>
                                                    {step.label}
                                                </span>
                                            </div>
                                        ];
                                        if (i < mesaTrackingSteps.length - 1) {
                                            items.push(
                                                <div key={`mline-${i}`} className={`flex-1 h-0.5 mt-[18px] ${isCompleted ? 'bg-green-600' : 'bg-slate-200'}`} />
                                            );
                                        }
                                        return items;
                                    })}
                                </div>

                                {/* Separador + Resumen del pedido */}
                                <div className="border-t border-slate-100 my-3" />
                                <div className="space-y-2">
                                    {summaryItems.map((item: any, idx: number) => (
                                        <div key={item.uniqueId ?? idx} className="flex justify-between text-[13px] text-slate-600">
                                            <span>{item.quantity}x {item.name}</span>
                                            <span>{formatPrice((item.price + (item.extrasList || []).reduce((a: number, b: any) => a + b.price * b.quantity, 0)) * item.quantity)}</span>
                                        </div>
                                    ))}
                                    {savedTotals && savedTotals.descuento > 0 && (
                                        <div className="flex justify-between text-[13px] text-green-600">
                                            <span>Descuento</span>
                                            <span>-{formatPrice(savedTotals.descuento)}</span>
                                        </div>
                                    )}
                                    <div className="flex justify-between font-black text-[15px] pt-2 border-t border-slate-100">
                                        <span>Total</span>
                                        <span className="text-green-700">{savedTotals ? formatPrice(savedTotals.total) : '…'}</span>
                                    </div>
                                </div>
                            </div>
                        )}
                    {/* 🔘 BOTONES DE ACCIÓN: dentro del MISMO área scrolleable (con padding para la zona segura del celular) */}
                    <div className="flex flex-col gap-3 -mx-6 mt-6 p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-white border-t border-gray-50">
                          {isMesa ? (
    <div className="flex flex-col gap-3 mt-auto pb-4">
        {/* LLAMAR MOZO: Siempre visible */}
        <button onClick={handleCallWaiter} disabled={callingWaiter} className="w-full disabled:opacity-60 bg-[#F0FAF6] border border-surface text-[#17A06D] py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-all">
            <Bell size={18} /> Llamar Mozo
        </button>

        {/* WHATSAPP: Visible cuando cancelado */}
        {orderStatus === 'cancelado' && (
            <button
                onClick={() => window.open(`whatsapp://send?phone=${String(phone).replace(/\D/g, '')}`)}
                className="w-full bg-green-700 text-white py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 animate-in zoom-in"
            >
                <MessageSquare size={18} /> Consultar por WhatsApp
            </button>
        )}

        {/* PAGAR CUENTA: Solo cuando entregado o completado y no empezó flujo de pago */}
        {pasoPago === 'inicio' && (orderStatus === 'entregado' || orderStatus === 'completado') && (
            <button
                onClick={() => setPasoPago('seleccion')}
                className="w-full bg-green-700 text-white py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-lg flex items-center justify-center gap-2 animate-in zoom-in"
            >
                <Wallet size={18} /> Pagar Cuenta
            </button>
        )}

        {/* PASO 2: SELECCIÓN DE MÉTODO */}
        {pasoPago === 'seleccion' && (
            <div className="space-y-3 animate-in slide-in-from-bottom-2">
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">¿Cómo deseás pagar?</p>
                <div className="grid grid-cols-1 gap-2">
                    {efectivoEnabled && (
                    <button onClick={() => handleNotificarPagoMesa('efectivo')} className="flex items-center justify-between p-4 bg-gray-50 border-2 border-gray-100 rounded-2xl font-bold text-sm hover:border-green-500 transition-all">
                        <div className="flex items-center gap-3"><Wallet className="text-green-600" /> Efectivo</div>
                        <Check size={16} className="text-gray-300"/>
                    </button>
                    )}
                    <button onClick={() => handleNotificarPagoMesa('tarjeta')} className="flex items-center justify-between p-4 bg-gray-50 border-2 border-gray-100 rounded-2xl font-bold text-sm hover:border-fresco transition-all">
                        <div className="flex items-center gap-3"><CreditCard className="text-fresco shrink-0" /><div className="text-left"><p>Tarjeta (Débito/Crédito)</p><p className="text-[10px] font-medium text-gray-400">El mozo te lleva el posnet</p></div></div>
                        <Check size={16} className="text-gray-300"/>
                    </button>
                    {transferenciaEnabled && !!aliasTransferencia?.trim() && (
                    <button onClick={() => setPasoPago('transferencia')} className="flex items-center justify-between p-4 bg-gray-50 border-2 border-gray-100 rounded-2xl font-bold text-sm hover:border-brasa transition-all">
                        <div className="flex items-center gap-3"><Landmark className="text-brasa" /> Transferencia</div>
                        <Check size={16} className="text-gray-300"/>
                    </button>
                    )}
                </div>
                <button onClick={() => setPasoPago('inicio')} className="w-full py-2 text-[9px] font-black text-gray-400 uppercase">Volver atrás</button>
            </div>
        )}

        {/* PASO 3: FORMULARIO TRANSFERENCIA */}
        {pasoPago === 'transferencia' && (
            <div className="space-y-4 animate-in zoom-in-95">
                <div className="bg-brasa/10 p-4 rounded-2xl border-2 border-brasa/20">
                    <p className="text-[9px] font-black text-brasa uppercase mb-1">Copiá nuestro Alias</p>
                    <div onClick={handleCopyAlias} className="flex justify-between items-center cursor-pointer">
                        <span className="font-black text-ink">{aliasTransferencia}</span>
                        <Copy size={16} className="text-brasa" />
                    </div>
                </div>

                <div className="flex justify-between items-center bg-white p-4 rounded-2xl border-2 border-gray-100">
                    <span className="text-[10px] font-black text-gray-400 uppercase">Monto a transferir</span>
                    <span className="font-black text-ink">{savedTotals ? formatPrice(savedTotals.total) : '…'}</span>
                </div>

                <div className="space-y-2 text-left">
                    <label className="text-[10px] font-black text-gray-400 uppercase ml-2">¿Quién transfiere? (Nombre y Apellido)</label>
                    <input 
                        type="text" 
                        value={nombreApellidoPago}
                        onChange={(e) => setNombreApellidoPago(e.target.value)}
                        className="w-full p-4 border-2 border-gray-100 rounded-2xl outline-none focus:border-brasa font-bold text-sm"
                        onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'center' })}
                        placeholder="Ej: Juan Pérez"
                    />
                </div>

                <button 
                    disabled={!nombreApellidoPago.trim()}
                    onClick={() => handleNotificarPagoMesa('transferencia')}
                    className="w-full bg-brasa text-white py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-lg disabled:opacity-50"
                >
                    Ya transferí
                </button>
                <button onClick={() => setPasoPago('seleccion')} className="w-full py-2 text-[9px] font-black text-gray-400 uppercase">Cambiar método</button>
            </div>
        )}

       {/* PASO 4: MENSAJES DE ESPERA SEGÚN EL MÉTODO */}
      {/* PASO 4: MENSAJES DE ESPERA Y ÉXITO */}
        {pasoPago === 'espera' && (
            <div className="animate-in fade-in zoom-in duration-500 min-h-[300px] flex flex-col justify-center">
                {orderStatus === 'completado' ? (
                    /* --- 🎊 PAGO CONFIRMADO (PANTALLA FINAL) --- */
                    <div className="bg-green-600 p-8 rounded-[2.5rem] text-center shadow-2xl">
                        <div className="bg-white/20 p-4 rounded-full w-20 h-20 flex items-center justify-center mx-auto mb-6">
                            <CheckCircle2 className="text-white" size={48} strokeWidth={3} />
                        </div>
                        <h4 className="text-2xl font-black text-white uppercase italic tracking-tighter mb-2">¡Pago Recibido!</h4>
                        <p className="text-sm text-green-50 font-medium leading-tight mb-8">
                            {metodoPago === 'transferencia' 
                                ? 'Confirmamos tu transferencia. ¡Muchas gracias por tu visita!' 
                                : '¡Gracias por elegirnos! Ya podés retirarte cuando desees.'}
                        </p>
                        <button 
                            onClick={handleFinalizarTodo}
                            className="w-full bg-white text-green-600 py-5 rounded-[2rem] font-black uppercase text-xs tracking-[0.2em] shadow-xl active:scale-95 transition-all"
                        >
                            Volver al Menú
                        </button>
                    </div>
                ) : (
                    /* --- ⏳ MENSAJES DE AVISO (SEGÚN MÉTODO) --- */
                    <>
                        {metodoPago === 'transferencia' ? (
                            <div className="space-y-4">
                                <div className="bg-white border-2 border-brasa/10 p-8 rounded-[2.5rem] text-center shadow-xl">
                                    <Loader2 className="animate-spin text-brasa mx-auto mb-4" size={40} />
                                    <h4 className="text-sm font-black text-gray-900 uppercase italic mb-2">Revisando Transferencia</h4>
                                    <p className="text-[11px] text-gray-500 font-medium leading-relaxed px-4">
                                        Ya avisamos al local. Aguardá un momento mientras confirman el ingreso de la transferencia.
                                    </p>
                                </div>
                                {/* Solo mostramos el "Esperando..." en transferencia */}
                                <div className="mt-2 p-3 bg-gray-50 rounded-2xl inline-flex items-center gap-2 mx-auto">
                                    <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
                                    <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Esperando confirmación</span>
                                </div>
                            </div>
                        ) : (
                            /* EFECTIVO O TARJETA */
                            <div className="bg-white border-2 border-fresco/10 p-8 rounded-[2.5rem] text-center shadow-xl">
                                <div className="w-16 h-16 bg-fresco/10 rounded-full flex items-center justify-center mx-auto mb-4">
                                    <Clock className="text-fresco animate-pulse" size={40} />
                                </div>
                                <h4 className="text-sm font-black text-gray-900 uppercase italic mb-2">¡Mozo en camino!</h4>
                                <p className="text-[11px] text-gray-500 font-medium leading-relaxed px-4">
                                    Ya avisamos que pagás con <b>{metodoPago === 'efectivo' ? 'Efectivo' : 'Tarjeta'}</b>. <br/> Enseguida se acercan a la mesa para cobrarte.
                                </p>
                            </div>
                        )}
                    </>
                )}
            </div>
        )}
    </div>
) : (
                                // --- BOTONES SOLO PARA ENVÍO/RETIRO ---
                                <>
                                    {trackingActiveStep === 4 && (
                                        <button
                                            onClick={() => { clearCart(); setActiveOrderId(null); }}
                                            className="w-full bg-green-700 text-white py-4 rounded-[18px] font-black uppercase text-[10px] tracking-widest animate-in fade-in"
                                        >
                                            Finalizar
                                        </button>
                                    )}
                                    <button
                                        onClick={() => window.open(`whatsapp://send?phone=${String(phone).replace(/\D/g, '')}`)}
                                        className={`w-full py-4 rounded-[18px] font-black uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 ${orderStatus === 'cancelado' ? 'bg-green-700 text-white' : 'bg-white border-2 border-green-700 text-green-700'}`}
                                    >
                                        <MessageSquare size={18} /> Consultar por WhatsApp
                                    </button>
                                </>
                            )}
                        </div>
                    </div>{/* cierra el área scrolleable única */}
                </div>
            </div>
            </>
        );
    }
}
    const subtotal = cart.reduce((acc: number, item: any) => {
        const extrasTotal = (item.extrasList || []).reduce((a: number, b: any) => a + (b.price * b.quantity), 0);
        return acc + (item.price + extrasTotal) * item.quantity;
    }, 0);
    const montoDescuento = appliedCoupon ? (subtotal * Number(appliedCoupon.discount_percent) / 100) : 0;

    // --- EVALUACIÓN DE REGLAS DE DESCUENTO AUTOMÁTICO ---
    // Parser estricto: Number("") y Number("   ") dan 0 (no NaN), así que un monto_minimo
    // vacío/blanco desde Supabase pasaría como umbral 0 y el descuento se aplicaría siempre.
    // Acá lo tratamos como "sin umbral" (null) en vez de 0.
    const parseMonto = (val: any): number | null => {
        if (val == null) return null;
        const trimmed = String(val).trim();
        if (trimmed === '') return null;
        const num = Number(trimmed);
        return Number.isFinite(num) ? num : null;
    };

    // Reglas por monto (envio_gratis / porcentaje / porcentaje_envio_gratis), ordenadas de mayor a menor
    // monto_minimo — se aplica solo la de mayor beneficio (el primer umbral que el subtotal alcanza).
    const montoRule = [...discountRules]
        .filter((r) => r.tipo !== 'efectivo' && parseMonto(r.monto_minimo) != null)
        .sort((a, b) => (parseMonto(b.monto_minimo)! - parseMonto(a.monto_minimo)!))
        .find((r) => subtotal >= parseMonto(r.monto_minimo)!);

    const efectivoRule = discountRules.find((r) => r.tipo === 'efectivo');
    const efectivoAplicaria = metodoPago === 'efectivo' && !!efectivoRule;

    // Si no se acumulan: gana la regla que tenga gana_si_no_acumula marcado. Si ninguna lo tiene
    // (o, por configuración ambigua, las dos lo tienen) → gana la regla de monto, mismo
    // comportamiento que antes de que existiera este campo.
    let montoGanadora = montoRule;
    let efectivoGana = false;
    if (montoRule && efectivoAplicaria) {
        if (montoRule.acumulable_efectivo === true) {
            efectivoGana = true;
        } else {
            const efectivoDeclaradaGanadora = !!efectivoRule!.gana_si_no_acumula && !montoRule.gana_si_no_acumula;
            if (efectivoDeclaradaGanadora) {
                montoGanadora = undefined;
                efectivoGana = true;
            }
        }
    } else if (efectivoAplicaria) {
        efectivoGana = true;
    }

    const autoFreeShipping = montoGanadora?.tipo === 'envio_gratis' || montoGanadora?.tipo === 'porcentaje_envio_gratis';

    let autoDescuento = 0;
    if (montoGanadora?.tipo === 'porcentaje' || montoGanadora?.tipo === 'porcentaje_envio_gratis') {
        autoDescuento += subtotal * Number(montoGanadora.porcentaje) / 100;
    }
    if (efectivoGana) {
        autoDescuento += subtotal * Number(efectivoRule!.porcentaje) / 100;
    }

    const envio = (() => {
      if (autoFreeShipping) return 0;
      if (metodoEnvio !== 'delivery') return 0;
      if (zoneStatus === 'flat')  return Number(deliveryCost) || 0;
      if (zoneStatus === 'zone1') return Number(deliveryZone1Cost) || 0;
      if (zoneStatus === 'zone2') return Number(deliveryZone2Cost) || 0;
      return 0; // 'calculating' o 'outside'
    })();
    // Pagando con Mercado Pago y envío por zonas, el envío es el de la cotización del servidor (0 con envío
    // gratis por monto, la misma regla que aplica el pago). Con efectivo y transferencia, el del navegador.
    const mpZoneShipping = metodoPago === 'mercadopago' && mpVisible && zonesDelivery && mpQuote ? mpShipping(mpQuote, autoFreeShipping) : null;
    const envioMostrado = mpZoneShipping ?? envio;
    const totalFinal = subtotal - montoDescuento - autoDescuento + envioMostrado;
    // El precio del servidor difiere del que calculó el navegador (borde de zona, GPS…)
    const mpShippingDiffers = mpZoneShipping !== null && !autoFreeShipping && !!mpQuote && mpQuote.cost !== envio;
    const cashTransferCount = (efectivoEnabled ? 1 : 0) + (transferenciaEnabled ? 1 : 0);
    const paymentMethodsCount = cashTransferCount + (mpVisible ? 1 : 0);


  const direccionCompleta = direccionEntreCalles.trim()
    ? `${direccionCalle} (entre ${direccionEntreCalles})`
    : direccionCalle;

  // Habilita "Calcular costo" con un dígito en cualquier posición (la ciudad que agrega el GPS al
  // final ya no lo bloquea). La calidad del punto la decide geocodeAddress (lib/geoResult.ts).
  const direccionListaParaBuscar = canCalculateCost(direccionCalle);

  // Cualquier falla (permiso, Google, red, sin resultados) deja el envío SIN zona ni precio
  // ('calculating', envío bloqueado) y se lo explica al cliente: nunca se asigna una zona por
  // defecto. La interpretación de las respuestas de Google está en lib/geoResult.ts.
  const reverseGeocode = async (lat: number, lng: number): Promise<GeoResult<ReverseAddress>> => {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (!apiKey) return { kind: 'error', motivo: 'sin_clave' };
    return fetchGeo(
      (url, init) => fetch(url, init),
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${apiKey}&language=es`,
      parseReverseGeocode,
    );
  };

  // Geocodifica una dirección de texto vía Google Maps Geocoding API (mismo proveedor que
  // reverseGeocode). Nominatim no tiene granularidad de housenumber para calles de Mercedes
  // ("calle 2 100" y "calle 2 365" resolvían al mismo punto) — Google sí interpola por número.
  const geocodeAddress = async (address: string): Promise<GeoResult<ForwardLocation>> => {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (!apiKey) return { kind: 'error', motivo: 'sin_clave' };
    const fullAddress = deliveryCity ? `${address}, ${deliveryCity}, Argentina` : address;
    const params = new URLSearchParams({
      address: fullAddress,
      key: apiKey,
      language: 'es',
      components: 'country:AR|administrative_area:Buenos Aires',
    });

    // Acotamos la búsqueda al radio de la zona más lejana configurada, para que
    // direcciones cortas/ambiguas ("calle 2 365") no resuelvan a un homónimo en otra
    // ciudad/provincia. Solo aplica si hay ubicación del local Y zona real configurada —
    // sin esos dos datos reales, no acotamos (sin fallback inventado).
    if (deliveryLat != null && deliveryLng != null && deliveryZonesEnabled && deliveryZone2Km) {
      const radiusKm = Number(deliveryZone2Km);
      const latPad = radiusKm / 111;
      const lngPad = radiusKm / (111 * Math.cos((deliveryLat * Math.PI) / 180));
      const south = deliveryLat - latPad;
      const north = deliveryLat + latPad;
      const west  = deliveryLng - lngPad;
      const east  = deliveryLng + lngPad;
      params.set('bounds', `${south},${west}|${north},${east}`);
    }

    return fetchGeo(
      (url, init) => fetch(url, init),
      `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`,
      parseForwardGeocode,
    );
  };

  // Sin la ubicación del local no hay distancia que medir: no se puede asignar zona
  const localSinUbicacion = deliveryLat == null || deliveryLng == null;

  const handleCalcularCosto = async () => {
    setDetectingLocation(true);
    setClientCoords(null);
    setUbicacionAviso(null);

    const myRequestId = ++geocodeRequestId.current;
    const result = await geocodeAddress(direccionCalle);
    if (myRequestId !== geocodeRequestId.current) { setDetectingLocation(false); return; } // respuesta vieja
    if (result.kind !== 'ok') {
      if (result.kind === 'error') console.error('[CartFooter] geocodificación falló:', result.motivo);
      setUbicacionAviso(avisoDireccionManual(result));
    } else if (localSinUbicacion) {
      setUbicacionAviso({ mensaje: GEO_MESSAGES.localSinUbicacion, opciones: 'general' });
    } else {
      setClientCoords({ lat: result.value.lat, lng: result.value.lng });
    }
    setDetectingLocation(false);
  };

  // "Buscar por GPS". clientCoords (y con él la zona y el precio) se guarda recién cuando la
  // geocodificación inversa devolvió una dirección completa (calle y número). Ante cualquier
  // falla (permiso, timeout, precisión, Google, sin altura) no se asigna zona, el botón sigue
  // visible y lo que el cliente haya escrito en "Calle y número" no se toca.
  const handleUseGps = () => {
    setDetectingLocation(true);
    setClientCoords(null);
    setUbicacionAviso(null);
    const myRequestId = ++geocodeRequestId.current;

    const fail = (mensaje: string, opciones: AvisoOpciones = 'general') => {
      setUbicacionAviso({ mensaje, opciones });
      setDetectingLocation(false);
    };

    if (!navigator.geolocation) { fail(GEO_MESSAGES.gpsNoSoportado); return; }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (myRequestId !== geocodeRequestId.current) { setDetectingLocation(false); return; } // respuesta vieja
        const { latitude, longitude, accuracy } = pos.coords;
        // Una posición por Wi-Fi o IP puede errar por kilómetros: cambiaría la zona
        if (!isGpsAccurate(accuracy)) { fail(gpsPocoPrecisaMessage(accuracy)); return; }

        const result = await reverseGeocode(latitude, longitude);
        if (myRequestId !== geocodeRequestId.current) { setDetectingLocation(false); return; } // respuesta vieja
        if (result.kind !== 'ok') {
          if (result.kind === 'error') console.error('[CartFooter] geocodificación inversa falló:', result.motivo);
          // Calle sin número (sin_altura): no se escribe una dirección a medias, se pide la altura
          const aviso = avisoGps(result);
          fail(aviso.mensaje, aviso.opciones);
          return;
        }
        if (localSinUbicacion) { fail(GEO_MESSAGES.localSinUbicacion); return; }

        // Reemplaza lo que haya escrito el cliente sin que el efecto de edición invalide el
        // resultado. Solo se marca si el texto cambia: con la misma dirección el efecto no corre,
        // y una marca sin consumir haría ignorar la próxima edición real (precio viejo).
        const address = result.value.address;
        setDireccionCalle((prev) => {
          if (prev !== address) skipNextAutoGeocode.current = true;
          return address;
        });
        setClientCoords({ lat: latitude, lng: longitude });
        setDetectingLocation(false);
      },
      (err) => {
        if (myRequestId !== geocodeRequestId.current) { setDetectingLocation(false); return; } // respuesta vieja
        fail(geoPositionErrorMessage(err?.code));
      },
      GEOLOCATION_OPTIONS,
    );
  };

  // Pago online con Mercado Pago (MP Connect). El servidor recalcula el total desde la base y
  // crea la preference; acá solo se validan los datos, se guarda el respaldo y se redirige.
  // NO vacía el carrito: si algo falla (o el pago no se completa) el cliente no pierde nada.
  const handlePayWithMp = () => payWithMp({ retried: false, quoteOverride: null });

  // retried: ya se recotizó una vez por cotizacion_vencida / cotizacion_no_coincide.
  // quoteOverride: la cotización recién pedida (el estado todavía no se actualizó en este render).
  const payWithMp = async ({ retried, quoteOverride }: { retried: boolean; quoteOverride: MpQuote | null }) => {
    if (isSending && !retried) return;
    setMpError('');
    const fail = (msg: string) => { setMpError(msg); setIsSending(false); };
    if (!mpVisible || !mpCart.ok) return fail(mpErrorMessage('no_disponible'));
    if (!nombre.trim()) return fail('Por favor, ingresá tu nombre.');
    if (!apellido.trim()) return fail('Por favor, ingresá tu apellido.');
    if (!telCliente.trim()) return fail('Ingresá tu teléfono para pagar con Mercado Pago.');
    if (metodoEnvio === 'delivery' && !direccionCalle.trim()) return fail('Ingresá la calle y número de envío.');

    const customerName = `${nombre.trim()} ${apellido.trim()}`;
    const address = metodoEnvio === 'delivery' ? direccionCompleta.trim() : '';
    if (customerName.length > 80) return fail('Nombre y apellido: máximo 80 caracteres en total.');
    if (telCliente.trim().length > 30) return fail('El teléfono es demasiado largo.');
    if (address.length > 200) return fail('La dirección es demasiado larga (máximo 200 caracteres).');
    if (aclaraciones.trim().length > 500) return fail('La aclaración es demasiado larga (máximo 500 caracteres).');

    setIsSending(true);
    // Envío por zonas: hace falta una cotización vigente. Si venció (o falta menos de 60 s) se pide otra;
    // si el precio cambió respecto del que se mostraba, se muestra y no se paga hasta otro toque.
    let quoteForPay: MpQuote | null = null;
    if (zonesDelivery) {
        quoteForPay = quoteOverride ?? (isQuoteUsable(mpQuote, direccionCalle, Date.now()) ? mpQuote : null);
        if (!quoteForPay) {
            const shownCost = mpQuote?.cost ?? null;
            const fresh = await requestQuote();
            if (!fresh) return fail(mpErrorMessage('cotizacion_requerida'));
            if (!fresh.ok) return fail(fresh.message);
            if (!autoFreeShipping && fresh.quote.cost !== shownCost) {
                return fail(`El envío para pago online es ${formatPrice(fresh.quote.cost)}. Revisá el total y tocá "Pagar con Mercado Pago" de nuevo.`);
            }
            quoteForPay = { ...fresh.quote, address: fresh.address ?? normalizeStreetForQuote(direccionCalle) };
        }
    }
    try {
        const res = await fetch('/api/checkout/mp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                restaurant_id: restaurantId,
                order_type: metodoEnvio,
                customer_name: customerName,
                customer_phone: telCliente.trim(),
                address,
                notes: aclaraciones.trim(),
                coupon_code: appliedCoupon?.code || '',
                cart: mpCart.items,
                expected_total: totalFinal, // el servidor frena si calcula otro total
                // Solo con envío por zonas; address es direccionCompleta (el servidor acepta "(entre …)")
                ...(quoteForPay ? { quote: quoteForPay.token } : {}),
            }),
        });
        const data = await res.json().catch(() => ({}));
        const totalChanged = (serverTotal: unknown) =>
            `El total cambió: ahora es ${formatPrice(Number(serverTotal))} y vos veías ${formatPrice(totalFinal)}. Revisá tu pedido y volvé a intentar.`;

        if (!res.ok) {
            const code = data?.error;
            if (zonesDelivery && (code === 'cotizacion_vencida' || code === 'cotizacion_no_coincide')) {
                // Se descarta y se pide otra UNA vez; con el mismo precio se reintenta el pago
                if (retried) return fail(mpErrorMessage(code));
                const fresh = await requestQuote();
                if (!fresh) return fail(mpErrorMessage(code));
                if (!fresh.ok) return fail(fresh.message);
                if (!autoFreeShipping && fresh.quote.cost !== quoteForPay?.cost) {
                    return fail(`El envío para pago online es ${formatPrice(fresh.quote.cost)}. Revisá el total y tocá "Pagar con Mercado Pago" de nuevo.`);
                }
                return payWithMp({ retried: true, quoteOverride: { ...fresh.quote, address: fresh.address ?? normalizeStreetForQuote(direccionCalle) } });
            }
            if (code === 'total_distinto') {
                // Descarta la cotización y vuelve a cotizar para mostrar el envío actual (sin pagar)
                if (zonesDelivery) await requestQuote();
                return fail(totalChanged(data.total));
            }
            return fail(mpErrorMessage(code));
        }

        let target: URL;
        try { target = new URL(String(data?.init_point)); } catch { return fail(mpErrorMessage('mp_error')); }
        if (target.protocol !== 'https:' || typeof data?.ref !== 'string' || !UUID_RE.test(data.ref)) {
            return fail(mpErrorMessage('mp_error'));
        }
        // Respaldo por si el servidor no aplicó expected_total
        if (!totalsMatch(totalFinal, data.total)) return fail(totalChanged(data.total));

        // Respaldo ANTES de salir: el ref (por si MP lo pierde) y el carrito (la ida a MP
        // descarta el estado en memoria; MpReturn lo devuelve si el pago no se completa).
        try {
            localStorage.setItem(MP_PENDING_KEY, JSON.stringify({ ref: data.ref, metodoEnvio, ts: Date.now(), restaurantId, cart }));
        } catch { /* sin respaldo: el back_url igual lleva el ref */ }
        window.onbeforeunload = null;
        window.location.assign(target.toString());
    } catch {
        fail('No pudimos conectar con Mercado Pago. Revisá tu conexión e intentá de nuevo.');
    }
  };

  const handleSendOrder = async () => {
    // Mercado Pago nunca pasa por el insert directo a orders: lo crea el webhook al confirmarse el pago
    if (metodoPago === 'mercadopago') return handlePayWithMp();
    if (!nombre.trim()) return alert("Por favor, ingresá tu nombre.");
    if (metodoEnvio !== 'mesa' && !apellido.trim()) return alert("Por favor, ingresá tu apellido.");
    if (metodoEnvio === 'delivery' && !direccionCalle.trim()) return alert("Ingresá la calle y número de envío.");
    if (metodoEnvio === 'delivery' && deliveryZonesEnabled && zoneStatus === 'calculating') return alert("Necesitamos tu ubicación para calcular el costo de envío");
    if (metodoEnvio === 'delivery' && deliveryZonesEnabled && zoneStatus === 'outside') return alert("Lo sentimos, no llegamos a tu zona");
    if (metodoEnvio === 'mesa' && !nroMesa) return alert("Por favor, seleccioná una mesa.");
    const nombreCompleto = metodoEnvio === 'mesa' ? nombre.trim() : `${nombre.trim()} ${apellido.trim()}`;
    // 🚀 VALIDACIÓN: Si eligió programar pero no seleccionó un horario
    if (metodoEnvio !== 'mesa' && scheduledActive && entregaTipo === 'programada' && !selectedSlot) {
        return alert("Por favor, seleccioná un horario para tu entrega programada.");
    }

    const isPlus = planType === 'plus';
    const isLight = planType === 'light';
    setIsSending(true);

    try {
        let orderRef = "WhatsApp";
        
        // 1. GUARDADO EN BASE DE DATOS (Solo si no es Light)
        if (!isLight) {
            // El pedido lo crea y lo cobra el SERVIDOR (POST /api/checkout/order): recalcula productos, extras,
            // cupón, descuentos y envío desde la base. Del navegador solo viajan ids, cantidades y datos de
            // contacto; total y envío van como referencia (expected_total / delivery_cost) y el servidor los
            // contrasta. El turno de caja también lo resuelve el servidor.
            const orderCart = convertCartForMp(cart, { allowHero: true });
            if (!orderCart.ok) {
                setIsSending(false);
                return alert(mpErrorMessage(orderCart.reason === 'combo' ? 'combo_no_soportado' : 'carrito_invalido'));
            }
            const orderRequest = {
                restaurant_id: restaurantId,
                order_type: metodoEnvio,
                payment_method: metodoPago,
                customer_name: nombreCompleto,
                customer_phone: telCliente,
                address: metodoEnvio === 'delivery' ? direccionCompleta : '',
                table_number: metodoEnvio === 'mesa' ? nroMesa : null,
                notes: aclaraciones,
                coupon_code: appliedCoupon?.code || null,
                scheduled_delivery_time: scheduledActive && entregaTipo === 'programada' ? selectedSlot : 'Inmediato',
                cart: orderCart.items,
                expected_total: totalFinal,
                delivery_cost: envio,
            };
            // El id se conserva entre intentos con el mismo contenido (un reintento tras un corte de red no duplica)
            const attempt = pickOrderAttempt(orderAttemptRef.current, JSON.stringify(orderRequest), newOrderId);
            orderAttemptRef.current = attempt;
            const newOrderUuid = attempt.id;

            let orderRes: Response;
            try {
                orderRes = await fetch('/api/checkout/order', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ...orderRequest, order_id: newOrderUuid }),
                });
            } catch {
                setIsSending(false);
                return alert('No pudimos enviar tu pedido. Revisá tu conexión e intentá de nuevo.');
            }
            const orderData = await orderRes.json().catch(() => ({} as any));
            if (!orderRes.ok) {
                setIsSending(false);
                const code = String(orderData?.error ?? '');
                if (code === 'total_distinto') {
                    // El menú, el cupón o los descuentos cambiaron: el próximo intento recalcula con un id nuevo
                    orderAttemptRef.current = null;
                    return alert(`El total cambió: ahora es ${formatPrice(Number(orderData?.total))} y vos veías ${formatPrice(totalFinal)}. Revisá tu pedido y volvé a intentar.`);
                }
                return alert(mpErrorMessage(code));
            }
            orderAttemptRef.current = null; // pedido completado: el próximo envío usa un id nuevo
            setActiveOrderId(newOrderUuid);
            localStorage.setItem("activeOrderId", newOrderUuid);
            localStorage.setItem("metodoEnvio", metodoEnvio);
            localStorage.setItem("nroMesa", nroMesa);
            orderRef = `#${newOrderUuid.slice(0, 5)}`;
        } else {
            setActiveOrderId('light-plan-order');
        }

        // 2. CONSTRUCCIÓN DEL MENSAJE
        // 2. CONSTRUCCIÓN DEL MENSAJE
let mensaje = `*¡Hola! Nuevo Pedido*\nRef: ${orderRef}\n------------------\n`;
mensaje += `👤 *Cliente:* ${nombreCompleto}\n`; // 👈 USAMOS NOMBRE COMPLETO AQUÍ
if (telCliente.trim()) {
    const telLimpio = telCliente.replace(/\D/g, '').replace(/^0/, '');
    const waLink = `https://wa.me/54${telLimpio}`;
    mensaje += `📱 *Tel:* ${waLink}\n`;
}
        
        // 🚀 AGREGAMOS EL HORARIO AL WHATSAPP
      // 🚀 BUSCÁ ESTA PARTE EN handleSendOrder:
    if (metodoEnvio !== 'mesa') {
        const infoHorario = (scheduledActive && selectedSlot) 
            ? `📅 PROGRAMADO (${selectedSlot} hs)` 
            : '🚀 LO ANTES POSIBLE';
        mensaje += `⏰ *Horario:* ${infoHorario}\n`;
    }

        if (metodoEnvio === 'delivery') {
          mensaje += `📍 *Dirección:* ${direccionCompleta}\n`;
        }
        if (metodoEnvio === 'mesa') mensaje += `🍽️ *${displayTableLabel(nroMesa)}*\n`;
        mensaje += `💳 *Pago:* ${metodoPago.toUpperCase()}\n\n*Pedido:*\n`;
        
        cart.forEach((item: any) => { 
            mensaje += `✅ *${item.quantity}x ${item.name}*\n`; 
            if (item.extrasList?.length > 0) {
                const sabores = item.extrasList.filter((ex: any) => ex.flavor);
                if (sabores.length > 0) mensaje += `      _Sabores: ${sabores.map((ex: any) => `${ex.quantity}x ${ex.name}`).join(', ')}_\n`;
                item.extrasList.filter((ex: any) => !ex.flavor).forEach((ex: any) => {
                    mensaje += `      _Extra: ${ex.quantity}x ${ex.name} por unidad (${formatPrice(ex.price)} c/u)_\n`; 
                });
            }
        });

        if (aclaraciones) mensaje += `\n📝 *Nota:* ${aclaraciones}\n`;
       // --- 🏁 BLOQUE DE TOTALES BLINDADO (UX Superior) ---
        mensaje += `\n------------------\n`;
        mensaje += `💰 *Subtotal (Productos):* ${formatPrice(subtotal)}\n`;
        
        if (appliedCoupon) {
            // Mostramos el código y el porcentaje explícito
            mensaje += `🎟️ *Cupón ${appliedCoupon.code} (-${appliedCoupon.discount_percent}%):* -${formatPrice(montoDescuento)}\n`;
            
            // Calculamos el subtotal de la comida YA con el descuento
            const subtotalNeto = subtotal - montoDescuento;
            mensaje += `✨ *Subtotal c/ Descuento:* ${formatPrice(subtotalNeto)}\n`;
        }

        // Descuento automático (pago en efectivo / por monto): sin esta línea el total no cerraba
        if (autoDescuento > 0) {
            mensaje += `🏷️ *Descuento aplicado:* −${formatPrice(autoDescuento)}\n`;
        }

        if (envio > 0) {
            // El signo + es clave para que entiendan que el envío suma después del descuento
            mensaje += `🚚 *Costo de Envío:* +${formatPrice(envio)}\n`;
        }

        mensaje += `------------------\n`;
        mensaje += `🔥 *TOTAL FINAL: ${formatPrice(totalFinal)}*`;
        mensaje += `\n------------------`;

        // 🚀 3. PROTOCOLO DE REDIRECCIÓN INTELIGENTE
        setIsVisible(false);

        if (metodoEnvio === 'mesa') {
            setIsVisible(false);
            window.onbeforeunload = null; 
            setIsSending(false);
            return; 
        }
// 🚀 3. PROTOCOLO DE REDIRECCIÓN INTELIGENTE
        setIsVisible(false);

        // Si es mesa, no hay redirección, solo silenciamos y salimos
        if (metodoEnvio === 'mesa') {
            window.onbeforeunload = null; 
            setIsSending(false);
            return; 
        }

       if (isLight || receiveWhatsapp === true) {
            const cleanPhone = String(phone).replace(/\D/g, ''); 
            const textEncoded = encodeURIComponent(mensaje);
            
            // 🚀 PROTOCOLO DIRECTO: El más estable para saltar a la App sin abrir pestañas web
            const protocolUrl = `whatsapp://send?phone=${cleanPhone}&text=${textEncoded}`;

            // 1. 🛠️ SILENCIAR PROTECCIÓN: Matamos el cartel de "¿Deseas abandonar?"
            // Recuerda: SlugPage debe tener el useEffect con la propiedad directa.
            window.onbeforeunload = null;
            
            // 2. 🚀 LÓGICA DE ÉXITO (Para el flujo visual de Snappy)
            if (isLight) {
                setTimeout(() => setShowSuccessScreen(true), 5000);
            }

            // 3. 🎯 REDIRECCIÓN LIMPIA Y DIRECTA
            // Usamos un pequeño delay y assign para que el navegador procese el comando 
            // sin generar artefactos visuales (cuadraditos negros) en Android.
            setTimeout(() => {
                window.location.assign(protocolUrl); 
            }, 100);

        } else {
            // Si el restaurante tiene el WhatsApp apagado (Solo Panel)
            console.log("Pedido guardado. Solo panel activado.");
        }
        
        setIsSending(false); 
        
    } catch (err) { 
        console.error("Error Snappy Core:", err); 
        alert("Error al procesar el pedido."); 
        setIsSending(false); 
    }
};
 if (!showSuccessScreen && (!cart || cart.length === 0 || !isVisible)) {
        if (cart.length > 0) return (
            /* Contenedor invisible que centra el área del botón en PC */
            <div className="fixed bottom-6 inset-x-0 z-[110] pointer-events-none flex justify-center">
                <div className="w-full max-w-md relative flex justify-end px-6">
                    {/* El botón ahora es relativo a este contenedor de max-w-md */}
                    <button 
                        onClick={() => setIsVisible(true)} 
                        className="pointer-events-auto bg-green-600 text-white p-4 rounded-full shadow-2xl active:scale-90 transition-transform hover:scale-105 relative"
                    >
                        <ShoppingBag size={28} />
                        <span className="absolute -top-1 -right-1 bg-alert text-white text-[10px] w-6 h-6 rounded-full flex items-center justify-center font-bold border-2 border-white">
                            {cart.length}
                        </span>
                    </button>
                </div>
            </div>
        );
        return null;
    }
return (
    /* 1. OVERLAY: Ahora ocupa toda la pantalla con un fondo oscuro suave. Si tocan arriba del modal, se cierra. */
    <div 
        className="fixed inset-0 z-[120] bg-black/40 backdrop-blur-[2px] flex flex-col justify-end"
        onClick={() => setIsVisible(false)} // FIX: Tocar afuera cierra el pedido
    >
        <div 
            onClick={(e) => e.stopPropagation()} // Evita que al tocar adentro del pedido se cierre
            className="w-full max-w-md mx-auto bg-slate-100 shadow-[0_-10px_40px_rgba(0,0,0,0.3)] rounded-t-[2.5rem] h-[85vh] flex flex-col overflow-hidden font-sans text-black animate-in slide-in-from-bottom-full duration-300"
        >
            
           
     {/* --- CABEZAL FIJO (BOTONES) --- */}
            <div className="bg-white border-b border-gray-100 px-6 py-4 flex justify-between items-center flex-shrink-0">
                <button 
                    onClick={() => setIsVisible(false)} 
                    className="flex items-center gap-1 text-gray-400 font-black text-[11px] uppercase tracking-widest active:opacity-50 cursor-pointer p-2 -ml-2"
                >
                    <ChevronDown size={20} strokeWidth={3} /> Seguir pidiendo
                </button>
                <button 
                    onClick={() => setIsVisible(false)} 
                    className="bg-gray-100 p-2 rounded-full text-gray-500 active:scale-90 transition-transform cursor-pointer"
                >
                    <X size={20} strokeWidth={3} />
                </button>
            </div>

            {/* --- CUERPO SCROLLEABLE (EL CARRITO NORMAL) --- */}
            <div className="flex-1 overflow-y-auto overscroll-contain no-scrollbar p-4 space-y-3 pb-32">
                <div className="flex items-center gap-3 px-1 mb-1">
                  <div className="w-9 h-9 bg-green-600 rounded-[10px] flex items-center justify-center shadow-sm">
                    <ShoppingBag size={18} className="text-white" />
                  </div>
                  <h2 className="text-xl font-black text-gray-800">Tu Pedido</h2>
                </div>
                
                <div className="space-y-3">
                    {cart.map((item: any) => (
                        <div key={item.uniqueId} className="bg-white rounded-[20px] border border-slate-200 p-[18px] shadow-sm">
                            <div className="flex justify-between items-center mb-2">
                                <div className="flex-1">
                                    <span className="text-gray-900 font-black text-base block leading-tight">{item.name}</span>
                                    <span className="text-green-600 font-bold text-sm">{formatPrice(item.price)}</span>
                                </div>
                                <div className="flex items-center gap-3">
                                    <button onClick={() => updateQuantity(item.uniqueId, item.quantity - 1)} className="w-9 h-9 flex items-center justify-center bg-white border border-slate-200 shadow-sm rounded-full text-alert active:scale-75"><Minus size={16} strokeWidth={3}/></button>
                                    <span className="font-black text-lg min-w-[20px] text-center">{item.quantity}</span>
                                    <button onClick={() => updateQuantity(item.uniqueId, item.quantity + 1)} className="w-9 h-9 flex items-center justify-center bg-green-600 rounded-full text-white active:scale-75"><Plus size={16} strokeWidth={3}/></button>
                                </div>
                            </div>
                            {item.extrasList?.some((ex: any) => ex.flavor) && (
                                <p className="pl-3 pt-2 mt-1.5 border-t border-dashed border-slate-100 text-[11px] leading-snug text-slate-500 font-bold">
                                    {item.extrasList.filter((ex: any) => ex.flavor).map((ex: any) => `${ex.name}${ex.quantity > 1 ? ` ×${ex.quantity}` : ''}`).join(' · ')}
                                </p>
                            )}
                            {item.extrasList?.filter((ex: any) => !ex.flavor).map((ex: any) => (
                                <div key={ex.id} className="flex justify-between items-center pl-3 py-1.5 mt-1.5 border-t border-dashed border-slate-100">
                                    <div className="flex flex-col flex-1"><span className="text-[11px] text-slate-500 font-bold">+ {ex.name} <span className="font-medium text-slate-400">(por unidad)</span></span><span className="text-[10px] text-green-600 font-bold">{formatPrice(ex.price)} c/u</span></div>
                                    <div className="flex items-center gap-2 mr-1">
                                        <button onClick={() => updateExtraQuantity(item.uniqueId, ex.id, ex.quantity - 1)} className="w-7 h-7 flex items-center justify-center bg-white border border-slate-200 shadow-sm rounded-full text-alert active:scale-75"><Minus size={13} strokeWidth={3}/></button>
                                        <span className="text-xs font-black">{ex.quantity}</span>
                                        <button onClick={() => updateExtraQuantity(item.uniqueId, ex.id, ex.quantity + 1)} className="w-7 h-7 flex items-center justify-center bg-green-600 rounded-full text-white active:scale-75"><Plus size={13} strokeWidth={3}/></button>
                                    </div>
                                </div>
                            ))}
                            {(() => {
                                const options = extrasForLine(item);
                                // Un helado con sabores ya viene armado: no se le suman adicionales sueltos.
                                if (options.length === 0 || (item.extrasList || []).some((ex: any) => ex.flavor)) return null;
                                const isOpen = extrasOpenFor === item.uniqueId;
                                return (
                                    <div className="pl-3 mt-1.5 pt-1.5 border-t border-dashed border-slate-100">
                                        <button
                                            onClick={() => setExtrasOpenFor(isOpen ? null : item.uniqueId)}
                                            className="text-[11px] font-black text-green-700 py-1"
                                        >
                                            {item.quantity > 1 ? '+ Agregar extra a 1 unidad' : '+ Agregar extra'}
                                        </button>
                                        {isOpen && (
                                            <div className="mt-1.5 space-y-1.5 animate-in fade-in slide-in-from-top-1">
                                                {options.map((ex: any) => (
                                                    <button
                                                        key={ex.id}
                                                        onClick={() => {
                                                            addExtraToOneUnit(item.uniqueId, { id: ex.id, name: ex.name, price: Number(ex.price) });
                                                            setExtrasOpenFor(null);
                                                        }}
                                                        className="w-full flex justify-between items-center px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-bold text-slate-600 hover:border-green-600 transition-colors"
                                                    >
                                                        <span>{ex.name}</span>
                                                        <span className="text-green-600">+{formatPrice(Number(ex.price))}</span>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })()}
                        </div>
                    ))}
                </div>

                <div className="bg-white rounded-[20px] border border-slate-200 p-[18px] mb-3 shadow-sm space-y-4">
    {/* MENSAJE DE AYUDA (Solo envío/retiro) */}
    {metodoEnvio !== 'mesa' && (
        <div className="bg-[#F0FAF6] border border-[#E8F7F1] rounded-[10px] p-2">
          <p className="text-[11px] font-bold text-fresco leading-tight">
            * Pedimos apellido para identificar tu transferencia más rápido en nuestra cuenta.
          </p>
        </div>
    )}

    {/* FILA 1: NOMBRE Y APELLIDO (Se adapta si es mesa o no) */}
    <div className={`grid ${metodoEnvio === 'mesa' ? 'grid-cols-1' : 'grid-cols-2'} gap-3`}>
        <div className="space-y-1">
            <label className="text-[10px] font-black text-gray-400 uppercase ml-2">Nombre</label>
            <input type="text" placeholder="Tu nombre" value={nombre} onChange={(e)=>setNombre(e.target.value)} className="w-full p-3 bg-white border border-gray-200 rounded-2xl text-sm outline-none focus:ring-2 focus:ring-green-500" />
        </div>
        
        {metodoEnvio !== 'mesa' && (
            <div className="space-y-1 animate-in fade-in">
                <label className="text-[10px] font-black text-gray-400 uppercase ml-2">Apellido</label>
                <input type="text" placeholder="Tu apellido" value={apellido} onChange={(e)=>setApellido(e.target.value)} className="w-full p-3 bg-white border border-gray-200 rounded-2xl text-sm outline-none focus:ring-2 focus:ring-green-500" />
            </div>
        )}
    </div>

    {/* FILA 2: WHATSAPP */}
    <div className="space-y-1">
        <label className="text-[10px] font-black text-gray-400 uppercase ml-2">Teléfono / WhatsApp</label>
        <input type="tel" placeholder="Ej: 1123456789" value={telCliente} onChange={(e)=>setTelCliente(e.target.value)} className="w-full p-3 bg-white border border-gray-200 rounded-2xl text-sm outline-none focus:ring-2 focus:ring-green-500" />
    </div>
                    {!tableIdFromQR && (
                    <div className="space-y-1">
                        <label className="text-[10px] font-black text-gray-400 uppercase ml-2">Método de Entrega</label>
                        <div className="flex bg-slate-100 rounded-[14px] p-1 gap-1">
                            {['delivery', 'retiro', 'mesa']
                                .filter(m => {
                                    if (m === 'mesa') {
                                        return planType === 'plus' && tableIdFromQR !== null;
                                    }
                                    return true;
                                })
                                .map((m) => (
                                    <button
                                        key={m}
                                        onClick={() => setMetodoEnvio(m)}
                                        className={`flex-1 py-2.5 rounded-[10px] text-[10px] font-black uppercase transition-all ${
                                            metodoEnvio === m ? 'bg-white shadow-sm text-green-600 font-black' : 'text-slate-400'
                                        }`}
                                    >
                                        {m === 'delivery' ? 'Envío' : m === 'retiro' ? 'Retiro' : 'Mesa'}
                                    </button>
                                ))
                            }
                        </div>
                    </div>
                    )}
                    {metodoEnvio === 'delivery' && (
                        <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
                            {/* Costo de envío */}
                            {/* GPS: siempre disponible con envío por zonas, haya o no texto escrito.
                                Con zona ya calculada (o fuera de zona) sirve para volver a ubicarse. */}
                            {deliveryZonesEnabled && (
                              <button
                                type="button"
                                onClick={handleUseGps}
                                disabled={detectingLocation}
                                className="bg-[#F0FAF6] border border-[#B8E8D4] text-fresco rounded-xl py-2 px-4 flex items-center gap-2 w-full justify-center font-semibold text-sm disabled:opacity-40 active:scale-95 transition-all"
                              >
                                {detectingLocation ? <Loader2 size={14} className="animate-spin" /> : <MapPin size={14} />}
                                {zoneStatus === 'calculating' ? 'Buscar por GPS' : 'Volver a ubicarme'}
                              </button>
                            )}
                            {deliveryZonesEnabled && (zoneStatus === 'calculating' || zoneStatus === 'outside') ? null : (
                              <div className="px-4 py-3 bg-green-50 rounded-[14px] border-2 border-green-200">
                                <div className="flex justify-between items-center">
                                  <span className="text-[10px] font-black text-green-700 uppercase tracking-widest">Costo de Envío</span>
                                  <span className="font-black text-[18px] text-green-700">{formatPrice(envio)}</span>
                                </div>
                                {deliveryZonesEnabled && (
                                  <p className="text-[10px] text-green-600 mt-0.5">Precio según distancia al local</p>
                                )}
                              </div>
                            )}
                            {/* Calle y número — obligatorio */}
                            <label className="text-[10px] font-black text-gray-400 uppercase ml-2">Calle y número *</label>
                            <input type="text" placeholder="Ej: Calle 28 N° 1112" value={direccionCalle} onChange={(e)=>setDireccionCalle(e.target.value)} className="w-full p-3 bg-white border border-gray-200 rounded-2xl text-sm outline-none focus:ring-2 focus:ring-green-500 shadow-inner" />
                            <p className="text-[10px] text-gray-400 ml-2">Podés editar el número si no es correcto</p>
                            {/* Entre calles — opcional */}
                            <label className="text-[10px] font-black text-gray-400 uppercase ml-2 mt-1 block">Entre calles <span className="font-medium normal-case text-gray-300">(opcional)</span></label>
                            <input type="text" placeholder="Ej: Entre 29 y 31" value={direccionEntreCalles} onChange={(e)=>setDireccionEntreCalles(e.target.value)} className="w-full p-3 bg-white border border-gray-200 rounded-2xl text-sm outline-none focus:ring-2 focus:ring-green-500 shadow-inner" />
                            {/* Calcular costo — aparece desde el primer carácter, se habilita con número al final */}
                            {deliveryZonesEnabled && zoneStatus === 'calculating' && direccionCalle.trim() !== '' && (
                              <button
                                type="button"
                                onClick={handleCalcularCosto}
                                disabled={detectingLocation || !direccionListaParaBuscar}
                                className="bg-[#F0FAF6] border border-[#B8E8D4] text-fresco rounded-xl py-2 px-4 flex items-center gap-2 w-full justify-center font-semibold text-sm disabled:opacity-40 active:scale-95 transition-all"
                              >
                                {detectingLocation ? <Loader2 size={14} className="animate-spin" /> : <Calculator size={14} />}
                                Calcular costo
                              </button>
                            )}
                            {/* No se pudo ubicar al cliente: sin zona ni precio, con las salidas posibles */}
                            {deliveryZonesEnabled && ubicacionAviso && zoneStatus === 'calculating' && (
                              <div role="alert" className="px-4 py-3 bg-alert/10 rounded-2xl border border-alert/20 space-y-1.5">
                                <div className="flex items-start gap-2">
                                  <XCircle size={14} className="text-alert shrink-0 mt-0.5" />
                                  <span className="text-[11px] font-black text-alert">{ubicacionAviso.mensaje}</span>
                                </div>
                                {ubicacionAviso.opciones === 'altura' ? (
                                  <ul className="text-[11px] text-graphite list-disc pl-8 space-y-0.5">
                                    <li>Completá la altura (por ejemplo "Calle 28 1124") y tocá "Calcular costo".</li>
                                    <li>Usá "Buscar por GPS" si estás en el lugar de entrega.</li>
                                    <li>
                                      Elegí{' '}
                                      <button type="button" onClick={() => setMetodoEnvio('retiro')} className="font-black underline">retiro en el local</button>.
                                    </li>
                                  </ul>
                                ) : (
                                  <ul className="text-[11px] text-graphite list-disc pl-8 space-y-0.5">
                                    <li>Completá tu calle y número a mano y tocá "Calcular costo".</li>
                                    <li>
                                      Elegí{' '}
                                      <button type="button" onClick={() => setMetodoEnvio('retiro')} className="font-black underline">retiro en el local</button>.
                                    </li>
                                    <li>
                                      {phone ? (
                                        <button type="button" onClick={() => window.open(`whatsapp://send?phone=${String(phone).replace(/\D/g, '')}`)} className="font-black underline">Escribile al local</button>
                                      ) : 'Contactá al local'}
                                      {' '}para coordinar el envío.
                                    </li>
                                  </ul>
                                )}
                              </div>
                            )}
                            {/* Feedback de error de zona */}
                            {deliveryZonesEnabled && zoneStatus === 'outside' && (
                              <div className="flex items-center gap-2 px-4 py-2.5 bg-alert/10 rounded-2xl border border-alert/20">
                                <XCircle size={14} className="text-alert shrink-0" />
                                <span className="text-[11px] font-black text-alert">Lo sentimos, no llegamos a tu zona</span>
                              </div>
                            )}
                        </div>
                    )}
                    {metodoEnvio === 'mesa' && (
                        <div className="space-y-3 animate-in fade-in slide-in-from-top-2 bg-white p-4 rounded-3xl border border-gray-100 shadow-inner">
                            {tableIdFromQR ? (
                                <div className="flex items-center gap-2 px-4 py-3 bg-brasa/10 border border-brasa/20 rounded-2xl">
                                    <span className="text-sm">🍽️</span>
                                    <span className="text-xs font-black text-ink uppercase tracking-tight">{mesaLabel || nroMesa}</span>
                                </div>
                            ) : (
                                <>
                                    <label className="text-[10px] font-black text-gray-400 uppercase ml-2 tracking-widest">Seleccioná tu mesa</label>
                                    {availableTables.length === 0 && (
                                        <div className="p-4 bg-gray-50 rounded-2xl border border-dashed border-gray-200 mt-2">
                                            <p className="text-[10px] text-gray-400 text-center italic">Cargando mesas o no hay mesas disponibles...</p>
                                        </div>
                                    )}
                                    <div className="grid grid-cols-3 gap-2">
                                        {availableTables.map((mesa: any) => (
                                            <button key={mesa.id} type="button" disabled={mesa.reserved} onClick={() => setNroMesa(mesa.name)} className={`p-3 rounded-2xl text-xs font-bold border-2 transition-all flex flex-col items-center gap-1 ${mesa.reserved ? 'bg-gray-50 border-gray-50 text-gray-300 cursor-not-allowed' : nroMesa === mesa.name ? 'border-green-600 bg-green-50 text-green-700 shadow-md scale-105' : 'border-gray-100 bg-white text-gray-500 hover:border-gray-200'}`}><span className="text-lg">{mesa.reserved ? '🔒' : '🍽️'}</span><span className="truncate w-full text-center">{mesa.name}</span></button>
                                        ))}
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                </div>
{/* 📅 SECCIÓN DE TURNOS (SÓLO APARECE SI ESTÁ ACTIVADO) */}
      {metodoEnvio !== 'mesa' && scheduledActive && (
        <div className="space-y-4 p-6 bg-[#F0FAF6]/40 rounded-[2.5rem] border border-[#E8F7F1]/50 mb-6 animate-in slide-in-from-top-4">
            <div className="flex items-center gap-2 mb-1">
                <div className="w-8 h-8 rounded-full bg-fresco text-white flex items-center justify-center shadow-lg shadow-surface">
                    <Clock size={16} strokeWidth={2.5} />
                </div>
                <div className="text-left">
                    <label className="text-[10px] font-black text-ink uppercase tracking-tighter leading-none">
                        {metodoEnvio === 'delivery' ? '¿A qué hora lo enviamos?' : '¿A qué hora lo retirás?'}
                    </label>
                    <p className="text-[8px] text-fresco font-bold uppercase tracking-widest mt-0.5 italic">Seleccioná un horario </p>
                </div>
            </div>

            {/* LISTA DE TURNOS GENERADOS DINÁMICAMENTE */}
            <div className="flex flex-wrap gap-2 mt-2 animate-in fade-in zoom-in duration-300">
                {(() => {
                    // Acepta la config vieja ({ interval, buffer }) además de interval_minutes / buffer_minutes
                    const config = normalizeDeliveryConfig(scheduled_delivery_config);
                    // Hora y día en Argentina; soporta franjas hasta 00:00 y que cruzan la medianoche (lib/deliverySlots.ts)
                    const availableBlocks = generateSlots(new Date(), scheduled_delivery_slots, config.intervalMinutes, config.bufferMinutes);

                    if (availableBlocks.length === 0) {
                        return (
                            <div className="w-full py-6 text-center bg-white/40 rounded-2xl border-2 border-dashed border-[#E8F7F1]">
                                <p className="text-[10px] font-black text-fresco uppercase tracking-widest italic text-center">
                                    No hay más turnos <br/> disponibles por hoy
                                </p>
                            </div>
                        );
                    }

                    return availableBlocks.map((slot) => (
                        <button 
                            key={slot.label}
                            type="button"
                            onClick={() => setSelectedSlot(slot.label)}
                            className={`px-4 py-2.5 rounded-2xl border-2 text-[11px] font-black transition-all ${
                                selectedSlot === slot.label 
                                ? 'border-fresco bg-white text-fresco shadow-md scale-105' 
                                : 'border-white bg-white/40 text-gray-400'
                            }`}
                        >
                            {slot.time} hs{slot.nextDay ? ` ${NEXT_DAY_SUFFIX}` : ''}
                        </button>
                    ));
                })()}
            </div>
        </div>
      )}
                {metodoEnvio !== 'mesa' && (
                    <div className="space-y-3 animate-in fade-in duration-300">
                        {paymentMethodsCount > 0 && (
                            <>
                                <label className="text-[10px] font-black text-gray-400 uppercase ml-2">
                                    Medio de Pago
                                </label>
                                {paymentMethodsCount === 1 && (
                                    <p className="text-xs text-graphite text-center mb-2">
                                        {efectivoEnabled
                                            ? 'Por el momento este local solo acepta efectivo'
                                            : transferenciaEnabled
                                            ? 'Por el momento este local solo acepta transferencia'
                                            : 'Por el momento este local solo acepta Mercado Pago'}
                                    </p>
                                )}
                                <div className={`grid gap-2 ${paymentMethodsCount > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>

{efectivoEnabled && (
<button
    onClick={() => setMetodoPago('efectivo')}
    className={`py-4 px-3 rounded-2xl border-2 flex items-center justify-center gap-2 font-bold text-sm transition-all ${
        metodoPago === 'efectivo'
        ? 'border-green-600 bg-green-50 text-green-700 shadow-md'
        : 'border-slate-200 text-slate-600 bg-white'
    }`}
>
    <Wallet size={18} /> Efectivo
</button>
)}

{transferenciaEnabled && (
<button
    onClick={() => setMetodoPago('transferencia')}
    className={`py-4 px-3 rounded-2xl border-2 flex items-center justify-center gap-2 font-bold text-sm transition-all ${
        metodoPago === 'transferencia'
        ? 'border-fresco bg-[#F0FAF6] text-[#17A06D] shadow-md'
        : 'border-slate-200 text-slate-600 bg-white'
    }`}
>
    <Landmark size={18} /> Transferencia
</button>
)}

{mpQuoting && !mpVisible && (
<button
    type="button"
    disabled
    className={`py-4 px-3 rounded-2xl border-2 flex items-center justify-center gap-2 font-bold text-xs transition-all opacity-60 border-slate-200 text-slate-500 bg-white ${cashTransferCount === 2 ? 'col-span-2' : ''}`}
>
    <Loader2 size={16} className="animate-spin" /> Calculando envío para pago online…
</button>
)}

{mpVisible && (
<button
    onClick={() => setMetodoPago('mercadopago')}
    className={`py-4 px-3 rounded-2xl border-2 flex items-center justify-center gap-2 font-bold text-sm transition-all ${cashTransferCount === 2 ? 'col-span-2' : ''} ${
        metodoPago === 'mercadopago'
        ? 'border-[#009EE3] bg-[#E6F6FD] text-[#007EB5] shadow-md'
        : 'border-slate-200 text-slate-600 bg-white'
    }`}
>
    <CreditCard size={18} /> Mercado Pago
</button>
)}
                                </div>
                            </>
                        )}

                        {mpQuoteFailed && (
                            <p role="alert" className="text-[11px] font-bold text-alert ml-2">
                                Mercado Pago no está disponible para esta dirección: {quoteError!.message}
                            </p>
                        )}
                        {mpShippingDiffers && (
                            <p className="text-[11px] font-bold text-[#007EB5] ml-2">
                                El envío para pago online es {formatPrice(mpQuote!.cost)}
                            </p>
                        )}

                        {paymentMethodsCount === 0 && mpLoaded && !mpQuoting && (
                            <div className="p-4 bg-alert/10 border-2 border-alert/20 rounded-2xl flex items-center gap-2.5">
                                <XCircle size={18} className="text-alert shrink-0" />
                                <p className="text-xs font-bold text-alert">
                                    {mpAvailable && !mpVisible && cashTransferCount === 0
                                        ? 'Mercado Pago no está disponible para este pedido (entrega programada, combo en el carrito o no pudimos calcular el envío para pago online). Cambiá el pedido para poder pagar.'
                                        : NO_METHODS_MESSAGE}
                                </p>
                            </div>
                        )}

                        {metodoPago === 'transferencia' && aliasTransferencia && (
                            <div className="space-y-2">
                                <div 
                                    onClick={handleCopyAlias} 
                                    className={`p-4 rounded-2xl flex justify-between items-center cursor-pointer transition-all border-2 ${copied ? 'bg-green-600 border-green-600 shadow-lg scale-[1.02]' : 'bg-[#F0FAF6] border-[#B8E8D4] shadow-sm active:scale-95'}`}
                                >
                                    <div className={copied ? 'text-white' : 'text-ink'}>
                                        <p className="text-[9px] font-black opacity-80 uppercase leading-none mb-1">
                                            {copied ? '¡COPIADO!' : 'TOCA PARA COPIAR ALIAS'}
                                        </p>
                                        <p className="text-sm font-black">{aliasTransferencia}</p>
                                    </div>
                                    {copied ? <Check size={20} className="text-white" /> : <Copy size={20} className="text-fresco" />}
                                </div>
                                
                                {copied && (
                                    <div className="bg-[#F0FAF6] text-ink px-4 py-3 rounded-2xl text-[11px] font-bold flex items-center gap-2 animate-in fade-in slide-in-from-top-1 border border-[#E8F7F1] shadow-sm">
                                        <MessageSquare size={16} className="text-fresco" />
                                        <span>¡Alias copiado! Enviame el comprobante luego de enviar el pedido.</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                <div className="space-y-2"><label className="text-[10px] font-black text-gray-400 uppercase ml-2">¿Alguna aclaración?</label><textarea placeholder="Deja aquí alguna nota" value={aclaraciones} onChange={(e) => setAclaraciones(e.target.value)} className="w-full p-4 bg-gray-50 border border-gray-200 rounded-3xl text-sm outline-none focus:ring-2 focus:ring-green-500 h-24 resize-none" /></div>

                <div className="pt-2 border-t border-gray-100 space-y-4">
                    <div className="bg-gray-50 p-4 rounded-[2rem] border border-gray-100 shadow-inner">
                        <label className="text-[10px] font-black text-gray-400 uppercase ml-2 mb-2 block tracking-widest">¿Tenés un cupón?</label>
                        {!appliedCoupon ? (
                            <div className="flex gap-2"><input type="text" placeholder="CÓDIGO" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} className="flex-1 p-3 bg-white border border-gray-200 rounded-2xl text-xs font-black uppercase outline-none focus:ring-2 focus:ring-green-500 text-gray-900" /><button onClick={applyCoupon} disabled={isValidating} className="bg-gray-900 text-white px-5 rounded-2xl text-[10px] font-black uppercase active:scale-95 disabled:opacity-50">{isValidating ? <Loader2 className="animate-spin" size={16}/> : 'Aplicar'}</button></div>
                        ) : (
                            <div className="flex justify-between items-center bg-green-100 border border-green-200 p-3 px-5 rounded-2xl animate-in zoom-in"><div className="flex flex-col text-left leading-tight"><span className="text-[9px] font-black text-green-700 uppercase tracking-tighter">Cupón Activado</span><span className="text-sm font-black text-green-800 italic">{appliedCoupon.code} (-{appliedCoupon.discount_percent}%)</span></div><button onClick={() => {setAppliedCoupon(null); setCouponCode("");}} className="text-green-700 p-1 hover:bg-green-200 rounded-full transition-colors"><X size={20} /></button></div>
                        )}
                        {couponError && <p className="text-[10px] text-alert font-bold mt-2 ml-2 italic animate-in fade-in">{couponError}</p>}
                    </div>
                    <div className="px-2 space-y-1 pb-4 bg-white rounded-[16px] p-4 border-t border-slate-100 shadow-[0_-4px_12px_rgba(0,0,0,0.04)]">
                        <div className="flex justify-between items-center text-[10px] font-black uppercase text-slate-400 tracking-tighter"><span>Subtotal</span><span>{formatPrice(subtotal)}</span></div>
                        {appliedCoupon && <div className="flex justify-between items-center text-[11px] font-black uppercase text-green-600 italic"><span>Descuento</span><span>-{formatPrice(montoDescuento)}</span></div>}
                        {autoDescuento > 0 && <div className="flex justify-between items-center text-[11px] font-black uppercase text-green-600 italic"><span>Descuento aplicado</span><span>-{formatPrice(autoDescuento)}</span></div>}
                        {/* Solo en envío: en retiro y mesa no hay envío (ni "envío gratis") */}
                        {metodoEnvio === 'delivery' && zoneStatus !== 'outside' && (
                            <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-tighter">
                                <span className="text-slate-400">Envío</span>
                                <span className={zoneStatus === 'calculating' && !autoFreeShipping ? 'text-graphite' : 'text-slate-400'}>
                                    {autoFreeShipping
                                        ? 'Envío gratis 🎉'
                                        : zoneStatus === 'calculating'
                                        ? 'Calculando...'
                                        : envioMostrado > 0
                                        ? formatPrice(envioMostrado)
                                        : 'Envío gratis 🎉'}
                                </span>
                            </div>
                        )}
                        <div className="flex justify-between items-end pt-2 mt-2 border-t border-dashed border-slate-200"><span className="text-xs font-black uppercase text-slate-700 mb-1">Total Final</span><span className="text-[20px] font-black text-green-700 tracking-tighter leading-none">{formatPrice(totalFinal)}</span></div>
                    </div>
                    {tableIdFromQR && mesaLabel && (
                        <div className="flex items-center gap-2 px-4 py-3 bg-brasa/10 border border-brasa/20 rounded-2xl">
                            <span className="text-sm">🍽️</span>
                            <span className="text-xs font-black text-ink uppercase tracking-tight">Pedido para {mesaLabel}</span>
                        </div>
                    )}
                    {metodoEnvio === 'delivery' && deliveryZonesEnabled && zoneStatus === 'calculating' && (
                      <div className="flex items-center justify-center gap-1.5 pb-1">
                        <HelpCircle size={13} className="text-slate-400 shrink-0" />
                        <p className="text-[11px] font-bold text-slate-400 text-center">Calculá el costo de envío para continuar</p>
                      </div>
                    )}
                    {metodoEnvio === 'delivery' && zoneStatus === 'outside' && (
                      <p className="text-[11px] font-bold text-alert text-center pb-1">No llegamos a tu zona de entrega</p>
                    )}
                    {mpError && metodoPago === 'mercadopago' && (
                        <p className="text-[11px] font-bold text-alert text-center pb-1 animate-in fade-in">{mpError}</p>
                    )}
                    <button
                        onClick={metodoPago === 'mercadopago' && mpVisible ? handlePayWithMp : handleSendOrder}
                        disabled={isSending || (metodoEnvio !== 'mesa' && paymentMethodsCount === 0) || (metodoEnvio === 'delivery' && deliveryZonesEnabled && (zoneStatus === 'calculating' || zoneStatus === 'outside'))}
                        className={`w-full bg-green-700 disabled:bg-slate-100 disabled:text-slate-400 text-white py-4 rounded-[18px] font-black flex items-center justify-center gap-3 shadow-[0_4px_20px_rgba(22,163,74,0.35)] text-[16px] active:scale-95 transition-all ${metodoPago === 'mercadopago' && mpVisible ? 'mb-3' : 'mb-10'}`}
                    >
                        {isSending ? (
                            <Loader2 className="animate-spin" size={24} />
                        ) : metodoPago === 'mercadopago' && mpVisible ? (
                            <>
                                <CreditCard size={24} />
                                Pagar con Mercado Pago
                            </>
                        ) : (
                            <>
                                <Send size={24} />
                                {metodoEnvio === 'mesa' ? 'Pedir ahora' : 'Enviar Pedido'}
                            </>
                        )}
                    </button>
                    {metodoPago === 'mercadopago' && mpVisible && (
                        <p className="text-[11px] font-bold text-slate-400 text-center mb-10">
                            Pagá con tarjeta o dinero en cuenta de Mercado Pago
                        </p>
                    )}
                </div>
            </div>
        </div>
        
        {/* --- TOAST DE AVISOS --- */}
        {aviso && (
            <div className="fixed top-10 inset-x-0 z-[3000] flex justify-center pointer-events-none px-4">
                <div className="bg-black text-white px-6 py-3 rounded-full shadow-2xl flex items-center gap-2 border border-white/10 animate-in fade-in zoom-in duration-300 max-w-[90vw]">
                    <Check size={16} className="text-green-500 shrink-0" />
                    <span className="font-bold text-xs uppercase tracking-widest truncate">{aviso}</span>
                </div>
            </div>
        )}

        {/* --- 🚀 PANTALLA INDEPENDIENTE DE ÉXITO (A LOS 5 SEGS) --- */}
      {/* --- 🚀 MODAL INDEPENDIENTE DE ÉXITO (CON TU DISEÑO ORIGINAL) --- */}
        {showSuccessScreen && (
            <div className="fixed inset-0 z-[120] bg-black/40 backdrop-blur-[2px] flex flex-col justify-end animate-in fade-in duration-300">
                <div className="w-full max-w-md mx-auto bg-white shadow-[0_-10px_40px_rgba(0,0,0,0.3)] rounded-t-[2.5rem] h-[85vh] flex flex-col overflow-hidden font-sans text-black animate-in slide-in-from-bottom-full duration-500">
                    
                    {/* CABEZAL FIJO */}
                    <div className="bg-white border-b border-gray-100 px-6 py-4 flex justify-end items-center flex-shrink-0">
                        <button 
                            onClick={() => {
                                setShowSuccessScreen(false);
                                handleFinalizarTodo();
                            }} 
                            className="bg-gray-100 p-2 rounded-full text-gray-500 active:scale-90 transition-transform cursor-pointer"
                        >
                            <X size={20} strokeWidth={3} />
                        </button>
                    </div>

                    {/* CUERPO DEL ÉXITO */}
                    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                        <div className="bg-green-100 p-4 rounded-full w-24 h-24 flex items-center justify-center mb-6 shadow-inner animate-in zoom-in duration-500 delay-200">
                            <CheckCircle2 className="text-green-600" size={50} strokeWidth={3} />
                        </div>
                        <h2 className="text-2xl font-black uppercase italic tracking-tighter text-gray-900 mb-2">
                            ¡Pedido Enviado!
                        </h2>
                        <p className="text-gray-500 text-xs font-bold leading-relaxed mb-8">
                            Te hemos redirigido a WhatsApp. Si tuviste algún problema, podés volver a intentarlo o avisarnos por acá.
                        </p>
                        
                        <div className="w-full max-w-sm mx-auto space-y-3">
                            <button 
                                onClick={() => window.open(`whatsapp://send?phone=${String(phone).replace(/\D/g, '')}`)}
                                className="w-full bg-green-600 text-white py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 shadow-lg mb-4 active:scale-95 transition-all"
                            >
                                <MessageSquare size={18} /> Reenviar WhatsApp
                            </button>
                            
                            <button 
                                onClick={() => {
                                    setShowSuccessScreen(false);
                                    handleFinalizarTodo();
                                }}
                                className="w-full bg-gray-900 text-white py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-md active:scale-95 transition-all"
                            >
                                Finalizar y Volver al Menú
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        )}

    </div>
  );
}