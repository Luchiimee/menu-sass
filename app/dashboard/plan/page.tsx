"use client";
export const dynamic = "force-dynamic";

import { useState, useEffect, useRef, Suspense } from "react";
import { friendlyChargeError } from "@/lib/chargeErrors";
import { useSearchParams, useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { toast } from "sonner";
import { Loader2, User, Check, CreditCard, Clock, FileText, X, RefreshCw } from "lucide-react";
import PaymentForm from "@/components/PaymentForm";
import { trialDayNumber, trialDaysLeft, firstChargeDate } from "@/lib/trial";
import { trialBaseDate } from "@/lib/trialBase";
import { PRE_NO_ID_CODE, PRE_NO_ID_MESSAGE } from "@/lib/cancelDecision";
import { whatsappLink } from "@/lib/email/contact";
import { PLAN_PRICES, PLAN_ORIGINAL_PRICES, formatARS } from "@/lib/plans";
import { pickShownCard, cardBrandName } from "@/lib/cardDisplay";
import { quotePlanChange } from "@/lib/planProration";
import CardTokenInput, { type CardTokenInputHandle } from "@/components/CardTokenInput";

type Restaurant = {
  id: string | null;
  mp_preapproval_id: string | null;
  business_hours: any;
  subscription_plan: string | null;
  subscription_status: string;
  name?: string;
  slug?: string;
  created_at?: string;
  trial_ends_at?: string | null;
  grace_period_until?: string | null;
  // Las trae el select('*') de loadData y de refreshRestaurantData; sirven para distinguir "servicio activo tras cancelar"
  first_paid_at?: string | null;
  card_last_four?: string | null;
  card_brand?: string | null;
  mp_customer_id?: string | null;
  // Tarjeta guardada para el cobro por cron (sin suscripción de MP)
  mp_card_id?: string | null;
  // Diferencia de un cambio de plan que no se pudo cobrar (lib/planChange); el cliente la paga desde acá con su CVV
  pending_prorate_amount?: number | string | null;
  pending_prorate_plan?: string | null;
  // Motivo del último cobro rechazado por el cron (status_detail de MP); lo escribe el servidor
  last_charge_error?: string | null;
};

const PLANS = [
  {
    id: 'light' as const,
    name: 'Light',
    tagline: 'Para empezar',
    price: PLAN_PRICES.light,
    originalPrice: PLAN_ORIGINAL_PRICES.light,
    accent: 'border-gray-500',
    badge: null,
    features: [
      { text: '20 Productos', included: true },
      { text: 'Código QR propio', included: true },
      { text: 'Horarios de atención', included: true },
      { text: 'Pedidos a WhatsApp', included: true },
      { text: 'Snapplink (2 links)', included: true },
      { text: 'Soporte por WhatsApp en horario comercial', included: true },
      { text: 'Imágenes y Videos', included: false },
      { text: 'Descuentos y Cupones', included: false },
      { text: 'Caja', included: false },
    ],
  },
  {
    id: 'go' as const,
    name: 'GO',
    tagline: 'Más potencia',
    price: PLAN_PRICES.go,
    originalPrice: PLAN_ORIGINAL_PRICES.go,
    accent: 'border-fresco',
    badge: 'POPULAR',
    features: [
      { text: '60 Productos', included: true },
      { text: 'Imágenes y Videos', included: true },
      { text: 'Snapplink (4 links)', included: true },
      { text: 'Descuentos y Cupones', included: true },
      { text: 'Seguimiento en Vivo', included: true },
      { text: 'Comandas e Impresión de Tickets', included: true },
      { text: 'Delivery por zonas', included: true },
      { text: 'Integración con Mercado Pago', included: true },
      { text: 'Soporte prioritario por WhatsApp', included: true },
      { text: 'Productos ilimitados', included: false },
      { text: 'Caja', included: false },
      { text: 'Gestión de Reservas', included: false },
    ],
  },
  {
    id: 'plus' as const,
    name: 'Plus',
    tagline: 'Profesional ✨',
    price: PLAN_PRICES.plus,
    originalPrice: PLAN_ORIGINAL_PRICES.plus,
    accent: 'border-fresco',
    badge: null,
    features: [
      { text: 'Productos Ilimitados', included: true },
      { text: 'SnappyLinks (6 enlaces)', included: true },
      { text: 'Caja', included: true },
      { text: 'Rentabilidad', included: true },
      { text: 'Gestión de Reservas', included: true },
      { text: 'Tickets y Comandas', included: true },
      { text: 'Gestión de Mesas', included: true },
      { text: 'Delivery por zonas', included: true },
      { text: 'Integración con billeteras', included: true },
      { text: 'Soporte por WhatsApp con respuesta en menos de 24hs', included: true },
    ],
  },
];

// Lookup por string (subscription_plan viene de la base): undefined si el plan es desconocido.
const prices: Record<string, number> = PLAN_PRICES;

function PlanContent() {
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );

  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState({ first_name: "", last_name: "", phone: "", email: "" });
  // Historial de facturación: cobros anotados por el servidor (billing_payments). Si la tabla no está o falla, queda vacío.
  const [payments, setPayments] = useState<{ id: string; amount: number | null; status: string; status_detail: string | null; plan: string | null; paid_at: string }[]>([]);
  const [restaurant, setRestaurant] = useState<Restaurant>({
    id: null, mp_preapproval_id: null, business_hours: {},
    subscription_plan: null, subscription_status: "trialing",
  });
  // Fecha desde la que cuenta la prueba: la más antigua entre el registro (perfil) y el alta del local (lib/trialBase)
  const [trialBase, setTrialBase] = useState<string | null>(null);
  const [processingPlan, setProcessingPlan] = useState<string | null>(null);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [paymentPlan, setPaymentPlan] = useState<string | null>(null);
  const [paymentMode, setPaymentMode] = useState<'subscribe' | 'update-card'>('subscribe');
  const [showProrateConfirm, setShowProrateConfirm] = useState(false);
  const [pendingPlanChange, setPendingPlanChange] = useState<string | null>(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  // Vista previa del cambio de plan (GET /api/subscriptions/change): cuánto hoy y cuánto/cuándo el próximo cobro
  const [estimatedProrate, setEstimatedProrate] = useState<{ amount: number; days: number; newPrice: number; nextChargeDate: string | null; reason: string }>({ amount: 0, days: 0, newPrice: 0, nextChargeDate: null, reason: '' });
  const [pendingPhone, setPendingPhone] = useState<string | null>(null);
  const [savingPhone, setSavingPhone] = useState(false);
  // Próximo cobro real (de la suscripción en MP o de la base); null = se usa el cálculo por defecto
  const [realNextCharge, setRealNextCharge] = useState<Date | null>(null);
  // true cuando ya se consultó la fecha real (llegue o no): hasta entonces no se muestra la calculada, que puede estar corrida
  const [nextChargeChecked, setNextChargeChecked] = useState(false);
  const [linkedCard, setLinkedCard] = useState<{ id?: string | null; brand: string; last4: string; expMonth: number; expYear: number } | null>(null);
  // Código de seguridad para los cobros únicos (diferencia al subir de plan / diferencia pendiente)
  const changeCardRef = useRef<CardTokenInputHandle>(null);
  const settleCardRef = useRef<CardTokenInputHandle>(null);
  const [settling, setSettling] = useState(false);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const paymentFormRef = useRef<HTMLDivElement>(null);
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    const needPhone = searchParams.get('requirePhone');
    if (needPhone === 'true') {
      toast.warning("¡Casi listo!", { description: "Por favor, completá tu WhatsApp para recibir avisos de pedidos.", duration: 5000 });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [searchParams]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) return;
        setUserId(session.user.id);

        const formatName = (str: string | any) => {
          if (!str) return '';
          return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
        };

        const { data: profileData } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
        const { data: restData } = await supabase.from('restaurants').select('*').eq('user_id', session.user.id).maybeSingle();
        const metadata = session.user.user_metadata;
        setTrialBase(trialBaseDate(profileData?.created_at, restData?.created_at, session.user.created_at)?.toISOString() ?? null);

        setProfile({
          first_name: formatName(profileData?.first_name || metadata.first_name || metadata.full_name?.split(' ')[0] || ''),
          last_name: formatName(profileData?.last_name || metadata.last_name || metadata.full_name?.split(' ').slice(1).join(' ') || ''),
          phone: profileData?.phone || metadata.whatsapp || metadata.phone || '',
          email: profileData?.email || session.user.email || '',
        });

        if (restData) {
          setRestaurant({
            ...restData,
            subscription_plan: restData.subscription_plan || null,
            subscription_status: restData.subscription_status || 'trialing',
          });
          // La tarjeta guardada se busca también con el modelo viejo (mp_card_id) o con una diferencia pendiente:
          // con ella el cobro de la diferencia pide solo el código de seguridad.
          if (restData.mp_preapproval_id || restData.mp_card_id || Number(restData.pending_prorate_amount) > 0) fetchLinkedCard();
          fetchNextCharge();
          try {
            const { data: pays, error: paysError } = await supabase
              .from('billing_payments')
              .select('id, amount, status, status_detail, plan, paid_at')
              .eq('restaurant_id', restData.id)
              .order('paid_at', { ascending: false })
              .limit(24);
            if (!paysError && pays) setPayments(pays);
          } catch { /* sin historial: se muestra el estado vacío */ }
        }
      } catch (error) {
        console.error("Error cargando datos:", error);
      } finally {
        setTimeout(() => setLoading(false), 300);
      }
    };
    loadData();
  }, []);

  // Día de la prueba (lib/trial): el día del alta es el 1 y el último es el 14.
  const trialDay = trialDayNumber(trialBase, new Date());
  const trialDaysRemaining = trialDaysLeft(trialBase, new Date());

  // Fechas siempre en hora Argentina (no la del navegador).
  const AR_TZ = "America/Argentina/Buenos_Aires";
  const arDay = (d: Date) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", { timeZone: AR_TZ, year: "numeric", month: "numeric", day: "numeric" })
        .formatToParts(d).map(x => [x.type, x.value])
    );
    return { y: Number(p.year), m: Number(p.month), d: Number(p.day) };
  };
  const fmtArDay = (d: Date) => d.toLocaleDateString("es-AR", { timeZone: AR_TZ, day: "numeric", month: "long" });

  const getChargeDate = () => {
    // Si se conoce la fecha real del próximo cobro, se muestra esa
    if (realNextCharge) return fmtArDay(realNextCharge);
    // Todavía no se consultó: un guion es mejor que una fecha calculada que puede no ser la real
    if (!nextChargeChecked) return '—';
    // El primer cobro es el trial_ends_at ya guardado (lo que cobra cron/charge) y, si está
    // vacío, el fin de la prueba por regla (00:00 AR del día 15). Ver firstChargeDate en lib/trial.
    const firstBilling = firstChargeDate(trialBase, restaurant.trial_ends_at);
    if (!firstBilling) return '—';
    const today = new Date();
    // Si el primer cobro aún no ocurrió, mostrarlo directamente
    if (firstBilling > today) return fmtArDay(firstBilling);
    // Si ya ocurrió, calcular el próximo aniversario mensual (día del mes de cobro, en hora Argentina)
    const billingDay = arDay(firstBilling).d;
    const t = arDay(today);
    let next = new Date(Date.UTC(t.y, t.m - 1, billingDay, 12));
    if (next <= new Date(Date.UTC(t.y, t.m - 1, t.d, 12))) next = new Date(Date.UTC(t.y, t.m, billingDay, 12));
    return fmtArDay(next);
  };

  const updateProfile = (field: string, value: string) => {
    setProfile(prev => ({ ...prev, [field]: value }));
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(async () => {
      if (!userId) return;
      try {
        const res = await fetch('/api/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, [field]: value }),
        });
        if (!res.ok) throw new Error();
        toast.success("Dato actualizado");
        window.dispatchEvent(new Event("profile-updated"));
      } catch {
        toast.error("Error al guardar");
      }
    }, 1000);
  };

  const savePhone = async () => {
    if (pendingPhone === null || !userId) return;
    setSavingPhone(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, phone: pendingPhone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al guardar');
      setProfile(prev => ({ ...prev, phone: pendingPhone }));
      setPendingPhone(null);
      toast.success("WhatsApp guardado");
      window.dispatchEvent(new Event("profile-updated"));
    } catch (err: any) {
      toast.error(err.message || "Error al guardar");
    } finally {
      setSavingPhone(false);
    }
  };


  // Paga una suscripción: de MP, con tarjeta y cobro por cron, o re-suscripta con días pagos (lib/planChange).
  const hasBillingSub = () => {
    const st = restaurant.subscription_status;
    const graceFuture = !!restaurant.grace_period_until && new Date(restaurant.grace_period_until) > new Date();
    return (!!restaurant.mp_preapproval_id && (st === 'active' || st === 'authorized' || st === 'trialing'))
      || (!!restaurant.mp_card_id && st === 'active')
      || (!!restaurant.mp_card_id && st === 'cancelled' && graceFuture);
  };

  const executePlanChange = async (planId: string, cardToken?: string) => {
    setProcessingPlan(planId);
    try {
      if (hasBillingSub()) {
        const res = await fetch('/api/subscriptions/change', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ plan: planId, cardToken }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          // 402: el banco rechazó el cobro de la diferencia → no se cambió nada. Otros: no se cambió nada.
          toast.error(data.message || data.error || 'No se pudo cambiar el plan', { duration: 8000 });
          return;
        }
        const next = data.nextChargeDate ? fmtArDay(new Date(data.nextChargeDate)) : 'tu próximo cobro';
        const monthly = formatARS(data.newPrice ?? prices[planId]);
        if (data.charged) {
          toast.success(`Listo, ya tenés ${planId.toUpperCase()}. Se cobró ${formatARS(data.amountToday)} de diferencia. Desde el ${next}: ${monthly}/mes.`, { duration: 8000 });
        } else if (data.pending) {
          toast.success(`Listo, ya tenés ${planId.toUpperCase()}. La diferencia de ${formatARS(data.amountToday)} se va a cobrar en los próximos días. Desde el ${next}: ${monthly}/mes.`, { duration: 9000 });
        } else {
          toast.success(`Listo, ya tenés ${planId.toUpperCase()}. Hoy no pagás nada. Desde el ${next}: ${monthly}/mes.`, { duration: 8000 });
        }
      } else {
        // La elección de plan sin cobro la escribe el servidor (subscription_plan no se escribe desde el navegador)
        const res = await fetch('/api/subscriptions/choose-plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ plan: planId }),
        });
        if (res.status === 409) {
          const data = await res.json().catch(() => ({}));
          toast.error(data.message || 'Para cambiar de plan con tu suscripción actual usá el flujo de pago.');
          return; // no se cambió nada: no se refresca el estado local
        }
        if (!res.ok) throw new Error('Error al elegir plan');
        toast.success(`Plan ${planId.toUpperCase()} seleccionado.`);
      }
      setRestaurant(prev => ({ ...prev, subscription_plan: planId }));
      window.dispatchEvent(new Event("profile-updated"));
      if (hasBillingSub()) refreshRestaurantData();
    } catch {
      toast.error("No se pudo cambiar el plan");
    } finally {
      setProcessingPlan(null);
    }
  };

  const handleChangePlan = async (planId: 'light' | 'go' | 'plus') => {
    if (planId === restaurant.subscription_plan) return;
    // Con suscripción paga siempre se muestra antes cuánto se paga hoy y cuánto desde el próximo cobro.
    if (hasBillingSub()) {
      setProcessingPlan(planId);
      try {
        const res = await fetch(`/api/subscriptions/change?plan=${planId}`);
        const preview = await res.json();
        if (!res.ok) { toast.error(preview.error || 'No se pudo calcular el cambio'); return; }
        setEstimatedProrate({
          amount: preview.amountToday ?? 0, days: preview.daysRemaining ?? 0, newPrice: preview.newPrice ?? prices[planId],
          nextChargeDate: preview.nextChargeDate ?? null, reason: preview.reason ?? '',
        });
        setPendingPlanChange(planId);
        setShowProrateConfirm(true);
      } catch {
        toast.error('No se pudo calcular el cambio');
      } finally {
        setProcessingPlan(null);
      }
      return;
    }
    executePlanChange(planId);
  };

  const handleActivatePlan = async (planId: 'light' | 'go' | 'plus') => {
    setProcessingPlan(planId);
    try {
      const res = await fetch('/api/subscriptions/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: planId }),
      });
      const data = await res.json();
      if (!res.ok) {
        // Trial vencido → ofrecer configurar pago
        if (data.error === 'trial_expired') {
          toast.error(data.message);
          handleOpenPaymentForm(planId);
          return;
        }
        throw new Error(data.error || 'Error');
      }
      setRestaurant(prev => ({ ...prev, subscription_plan: planId, subscription_status: 'trialing' }));
      window.dispatchEvent(new Event("profile-updated"));
      toast.success(`Plan ${planId.toUpperCase()} activado. Tenés 14 días gratis para probarlo.`);
      router.push('/dashboard/templates');
    } catch {
      toast.error("No se pudo activar el plan");
    } finally {
      setProcessingPlan(null);
    }
  };

  const handleOpenPaymentForm = (planId: string) => {
    if (!profile.email) { toast.error("Falta el email de tu perfil."); return; }
    setPaymentPlan(planId);
    setPaymentMode('subscribe');
    setShowPaymentForm(true);
    setTimeout(() => paymentFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  };

  const handleOpenUpdateCard = () => {
    setPaymentPlan(restaurant.subscription_plan || 'light');
    setPaymentMode('update-card');
    setShowPaymentForm(true);
    setTimeout(() => paymentFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  };

  const fetchNextCharge = async () => {
    try {
      const res = await fetch('/api/subscriptions/next-charge');
      const data = await res.json();
      const d = data?.nextChargeDate ? new Date(data.nextChargeDate) : null;
      setRealNextCharge(d && !isNaN(d.getTime()) ? d : null);
    } catch {
      setRealNextCharge(null);
    } finally {
      setNextChargeChecked(true);
    }
  };

  const fetchLinkedCard = async () => {
    try {
      const res = await fetch('/api/subscriptions/card');
      const data = await res.json();
      setLinkedCard(data.card ?? null);
    } catch {
      setLinkedCard(null);
    }
  };

  const refreshRestaurantData = async () => {
    const { data: restData } = await supabase
      .from('restaurants')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (restData) setRestaurant(prev => ({ ...prev, ...restData }));
    fetchLinkedCard();
    fetchNextCharge();
    window.dispatchEvent(new Event("profile-updated"));
  };

  const handlePaymentSuccess = async () => {
    setShowPaymentForm(false);
    setPaymentPlan(null);
    // Recargar desde Supabase para obtener mp_preapproval_id actualizado
    await refreshRestaurantData();
  };

  const handleCancelPlan = async () => {
    setProcessingPlan(restaurant.subscription_plan);
    try {
      const response = await fetch("/api/mercadopago/subscription/cancel", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      if (response.ok) {
        // El servidor devuelve serviceUntil (ISO) si el servicio sigue activo hasta el fin del período pagado
        const okBody = await response.json().catch(() => null);
        const serviceUntil: string | null = typeof okBody?.serviceUntil === 'string' ? okBody.serviceUntil : null;
        setRestaurant(prev => ({
          ...prev,
          subscription_status: 'cancelled',
          mp_preapproval_id: null,
          ...(serviceUntil ? { grace_period_until: serviceUntil } : {}),
        }));
        setLinkedCard(null);
        const untilShort = serviceUntil
          ? new Date(serviceUntil).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' })
          : null;
        toast.success(untilShort ? `Suscripción cancelada. Tu servicio sigue activo hasta el ${untilShort}.` : "Suscripción cancelada.");
        window.dispatchEvent(new Event("profile-updated"));
      } else {
        const body = await response.json().catch(() => null);
        if (body?.code === PRE_NO_ID_CODE) {
          // La suscripción de MP no está vinculada: no se canceló nada, el estado local no cambia.
          toast.error(body.message || PRE_NO_ID_MESSAGE, {
            duration: 20000,
            action: {
              label: "WhatsApp",
              onClick: () => window.open(whatsappLink("Hola, quiero cancelar mi suscripción de Mercado Pago y no pude hacerlo desde Snappy."), "_blank"),
            },
          });
          return;
        }
        throw new Error();
      }
    } catch { toast.error("Error al cancelar la suscripción."); }
    finally { setProcessingPlan(null); setShowCancelConfirm(false); }
  };

  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-gray-300" size={40} /></div>;

  const isActive = restaurant.subscription_status === 'authorized' || restaurant.subscription_status === 'active';
  const isCancelled = restaurant.subscription_status === 'cancelled';
  const isPaused = restaurant.subscription_status === 'paused';
  const isTrialing = restaurant.subscription_status === 'trialing';

  // Ventana de gracia: si existe y es futura, no se puede cargar tarjeta todavía
  const inGracePeriod = !!(
    restaurant.grace_period_until &&
    new Date(restaurant.grace_period_until) > new Date()
  );
  const graceUntilFormatted = restaurant.grace_period_until
    ? new Date(restaurant.grace_period_until).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })
    : '';

  // "Servicio activo tras cancelar": cancelado, con gracia futura y que ya pagó alguna vez (first_paid_at o
  // mp_customer_id). Es distinto de la gracia de migración o de pago fallido, que no cumple esta regla y se muestra
  // como siempre. NO habilita reactivar: los botones de tarjeta y de reactivar siguen ocultos mientras dure la gracia
  // (reactivar cobra en el acto y se pagaría dos veces el período); al vencer sale el flujo normal "Re-activar".
  const serviceActiveAfterCancel = isCancelled && inGracePeriod && (!!restaurant.first_paid_at || !!restaurant.mp_customer_id);
  // Canceló, le quedan días pagos y ya volvió a cargar tarjeta: el cron cobra al vencer la gracia (lib/planChange 'resub').
  const resubscribed = isCancelled && inGracePeriod && !!restaurant.mp_card_id;
  // Puede volver a suscribirse sin pagar dos veces: canceló con días pagos y todavía no cargó tarjeta.
  const canResubscribe = serviceActiveAfterCancel && !resubscribed;
  // Al volver a suscribirse eligiendo otro plan: cuánto paga hoy (misma regla que el servidor) y desde cuándo el mensual.
  const resubQuote = (planId: string) => quotePlanChange({
    currentPrice: prices[restaurant.subscription_plan as string] ?? 0,
    newPrice: prices[planId] ?? 0,
    renewal: restaurant.grace_period_until ?? null,
    now: new Date(),
  });
  const shownCard = pickShownCard({ last4: restaurant.card_last_four, brand: restaurant.card_brand }, linkedCard);
  const graceUntilShort = restaurant.grace_period_until
    ? new Date(restaurant.grace_period_until).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' })
    : '';

  return (
    <>
      {/* Modal de confirmación de cancelación */}
      {showCancelConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-[2rem] w-full max-w-sm shadow-2xl p-8 animate-in zoom-in-95 duration-200">
            <h3 className="font-black text-lg uppercase italic tracking-tighter text-gray-900 mb-3">
              ¿Cancelar tu suscripción?
            </h3>
            <ul className="space-y-2 text-sm text-gray-500 mb-6 leading-snug">
              <li>No se te va a cobrar más.</li>
              <li>Tu menú y tu panel siguen funcionando hasta el final del período que ya pagaste. Después queda limitado.</li>
              <li>Guardamos tus datos por 3 meses. Si volvés en ese tiempo, elegís un plan y recuperás todo como lo dejaste.</li>
            </ul>
            <div className="flex gap-3">
              <button
                onClick={() => setShowCancelConfirm(false)}
                disabled={processingPlan !== null}
                className="flex-1 py-3 border border-gray-200 text-gray-600 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-gray-50 disabled:opacity-50"
              >
                Volver
              </button>
              <button
                onClick={handleCancelPlan}
                disabled={processingPlan !== null}
                className="flex-1 py-3 bg-alert text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:opacity-90 disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {processingPlan !== null ? <Loader2 size={14} className="animate-spin" /> : null}
                Sí, cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de confirmación del cambio de plan: hoy y desde el próximo cobro */}
      {showProrateConfirm && pendingPlanChange && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-[2rem] w-full max-w-sm shadow-2xl p-8 animate-in zoom-in-95 duration-200">
            <h3 className="font-black text-lg uppercase italic tracking-tighter text-gray-900 mb-4">
              Cambiar a Plan {pendingPlanChange.toUpperCase()}
            </h3>
            <div className="space-y-3 mb-6">
              <div className="p-4 bg-gray-50 rounded-2xl">
                <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Hoy pagás</p>
                <p className="text-2xl font-black text-gray-900">{estimatedProrate.amount > 0 ? formatARS(estimatedProrate.amount) : 'Nada'}</p>
                <p className="text-[11px] text-gray-500 font-semibold mt-1 leading-snug">
                  {estimatedProrate.amount > 0
                    ? `La diferencia por los ${estimatedProrate.days} días que faltan para tu próximo cobro.`
                    : estimatedProrate.reason === 'near_renewal'
                      ? `Faltan ${estimatedProrate.days} ${estimatedProrate.days === 1 ? 'día' : 'días'} para tu próximo cobro: no te cobramos la diferencia.`
                      : 'Al bajar de plan no se cobra ni se devuelve nada.'}
                </p>
              </div>
              <div className="p-4 bg-gray-50 rounded-2xl">
                <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">
                  Desde {estimatedProrate.nextChargeDate ? `el ${fmtArDay(new Date(estimatedProrate.nextChargeDate))}` : 'tu próximo cobro'}
                </p>
                <p className="text-2xl font-black text-gray-900">{formatARS(estimatedProrate.newPrice)}<span className="text-sm text-gray-400 font-bold"> /mes</span></p>
              </div>
              {estimatedProrate.amount > 0 && (
                <div className="p-4 border border-gray-100 rounded-2xl">
                  <CardTokenInput
                    ref={changeCardRef}
                    savedCardId={linkedCard?.id ?? null}
                    savedCardLabel={linkedCard ? `${cardBrandName(linkedCard.brand)} ···· ${linkedCard.last4}` : null}
                  />
                  <p className="text-[10px] text-gray-400 font-semibold mt-2">Mercado Pago pide el código de seguridad en cada pago único. No se guarda.</p>
                </div>
              )}
              <p className="text-[10px] text-gray-400 font-bold">El plan nuevo se activa en el momento.</p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => { setShowProrateConfirm(false); setPendingPlanChange(null); }}
                className="flex-1 py-3 border border-gray-200 text-gray-600 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                onClick={async () => {
                  let token: string | undefined;
                  if (estimatedProrate.amount > 0) {
                    try { token = await changeCardRef.current?.getToken(); }
                    catch (e: any) { toast.error(e?.message || 'Revisá el código de seguridad'); return; }
                  }
                  setShowProrateConfirm(false);
                  executePlanChange(pendingPlanChange, token);
                }}
                className="flex-1 py-3 bg-black text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-gray-900"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto space-y-6 pb-24 px-4 pt-24 md:pt-10 animate-in fade-in duration-500">

        {/* HEADER */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-100 pb-6">
          <div>
            <h1 className="text-2xl font-black text-gray-900 italic uppercase tracking-tighter leading-none">Mi Plan Snappy</h1>
            <p className="text-xs text-gray-400 font-bold mt-2 uppercase tracking-widest">Gestión de suscripción y facturación</p>
          </div>
          {trialDay >= 1 && trialDay <= 14 && (
            <span className="flex items-center gap-1.5 px-3 py-1 bg-[#F0FAF6] text-fresco rounded-full text-[10px] font-black uppercase tracking-tighter border border-[#E8F7F1]">
              <Clock size={12} /> Día {trialDay} de 14 gratis
            </span>
          )}
        </header>

        {/* MIS DATOS + ESTADO */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
            <div className="flex items-center gap-3 mb-4">
              <User size={18} className="text-fresco" />
              <h2 className="font-bold text-lg text-gray-900 uppercase italic tracking-tighter">Mis Datos</h2>
            </div>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[9px] font-black text-gray-400 mb-1 block uppercase">Nombre</label>
                  <input value={profile.first_name} onChange={(e) => updateProfile("first_name", e.target.value)} className="w-full p-2.5 bg-gray-50 border-none rounded-xl text-xs font-bold outline-none focus:ring-2 ring-black/5" />
                </div>
                <div>
                  <label className="text-[9px] font-black text-gray-400 mb-1 block uppercase">Apellido</label>
                  <input value={profile.last_name} onChange={(e) => updateProfile("last_name", e.target.value)} className="w-full p-2.5 bg-gray-50 border-none rounded-xl text-xs font-bold outline-none focus:ring-2 ring-black/5" />
                </div>
              </div>
              <div>
                <label className="text-[9px] font-black text-gray-400 mb-1 block uppercase tracking-widest">WhatsApp de Aviso</label>
                <div className="flex gap-2">
                  <input
                    value={pendingPhone ?? profile.phone}
                    onChange={(e) => setPendingPhone(e.target.value)}
                    placeholder="Ej: +54911..."
                    className={`flex-1 p-2.5 bg-gray-50 border-none rounded-xl text-xs font-bold outline-none transition-all duration-500 ${searchParams.get('requirePhone') === 'true' && !profile.phone ? 'ring-2 ring-brasa animate-pulse bg-brasa/10' : 'focus:ring-2 ring-black/5'}`}
                  />
                  {pendingPhone !== null && pendingPhone !== profile.phone && (
                    <button
                      onClick={savePhone}
                      disabled={savingPhone}
                      className="px-3 py-2 bg-black text-white rounded-xl text-[9px] font-black uppercase tracking-widest hover:bg-gray-900 transition-colors disabled:opacity-50 shrink-0"
                    >
                      {savingPhone ? '...' : 'Guardar'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          <section className="bg-white p-8 rounded-[2rem] border border-gray-100 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <CreditCard size={20} className="text-gray-900" />
                  <h2 className="font-bold text-lg text-gray-900 uppercase italic tracking-tighter">Estado de Suscripción</h2>
                </div>
                <span className="bg-gray-100 text-gray-500 text-[8px] font-black px-2 py-1 rounded uppercase tracking-tighter">
                  Desde {restaurant?.created_at ? new Date(restaurant.created_at).toLocaleDateString('es-AR', { month: 'short', year: 'numeric' }) : '...'}
                </span>
              </div>

              {restaurant?.subscription_plan ? (
                <div className="space-y-4">
                  <div>
                    <p className="text-xl font-black text-gray-900 uppercase italic tracking-tighter flex items-center gap-2">
                      Plan {restaurant.subscription_plan}
                      {isActive && <Check size={16} className="text-fresco" />}
                    </p>
                    {isTrialing && !inGracePeriod && <p className="text-[11px] text-fresco font-bold uppercase tracking-wide mt-1">Periodo de prueba: <span className="font-black">{trialDaysRemaining} días restantes</span></p>}
                    {isCancelled && !inGracePeriod && (
                      <div className="mt-2 p-3 bg-brasa/10 rounded-2xl border border-brasa/10">
                        <p className="text-[10px] text-brasa font-black uppercase">Cancelada. Re-suscribite antes del <span className="underline">{getChargeDate()}</span>.</p>
                      </div>
                    )}
                    {isPaused && !inGracePeriod && (
                      <div className="mt-2 p-3 bg-alert/10 rounded-2xl border border-alert/10">
                        <p className="text-[10px] text-alert font-black uppercase">Pago fallido. Actualizá tu tarjeta para reactivar.</p>
                        {restaurant.last_charge_error && (
                          <p className="text-[10px] text-alert/80 font-bold mt-1 leading-snug">{friendlyChargeError(restaurant.last_charge_error)}</p>
                        )}
                      </div>
                    )}
                    {isActive && !inGracePeriod && <p className="text-[11px] text-gray-400 font-bold uppercase tracking-wide mt-1">Próximo cobro: <span className="text-gray-900">{getChargeDate()}</span></p>}
                  </div>

                  {Number(restaurant.pending_prorate_amount) > 0 && (
                    <div className="p-4 bg-alert/10 rounded-2xl border border-alert/10 space-y-3">
                      <p className="text-[10px] text-alert font-black uppercase leading-relaxed">
                        Tenés una diferencia pendiente de {formatARS(Number(restaurant.pending_prorate_amount))} por el cambio a {String(restaurant.pending_prorate_plan ?? '').toUpperCase()}.
                      </p>
                      <CardTokenInput
                        ref={settleCardRef}
                        savedCardId={linkedCard?.id ?? null}
                        savedCardLabel={linkedCard ? `${cardBrandName(linkedCard.brand)} ···· ${linkedCard.last4}` : null}
                      />
                      <button
                        disabled={settling}
                        onClick={async () => {
                          setSettling(true);
                          try {
                            const cardToken = await settleCardRef.current?.getToken();
                            const res = await fetch('/api/subscriptions/settle-prorate', {
                              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cardToken }),
                            });
                            const data = await res.json().catch(() => ({}));
                            if (!res.ok) throw new Error(data.error || 'No se pudo pagar la diferencia');
                            toast.success(`Listo, se pagó la diferencia de ${formatARS(data.amount)}.`);
                            await refreshRestaurantData();
                          } catch (e: any) {
                            toast.error(e?.message || 'No se pudo pagar la diferencia', { duration: 8000 });
                          } finally {
                            setSettling(false);
                          }
                        }}
                        className="w-full py-2.5 text-[9px] font-black uppercase italic tracking-tighter rounded-xl bg-black text-white flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {settling ? <Loader2 size={12} className="animate-spin" /> : 'Pagar diferencia'}
                      </button>
                    </div>
                  )}
                  {resubscribed && (
                    <div className="p-4 bg-[#F0FAF6] rounded-2xl border border-[#E8F7F1]">
                      <p className="text-[10px] text-[#17A06D] font-black uppercase leading-relaxed">
                        Te volviste a suscribir. Tu próximo cobro es el <span className="underline">{graceUntilShort}</span> por {formatARS(prices[restaurant.subscription_plan as string] ?? 0)}.
                      </p>
                    </div>
                  )}
                  {canResubscribe && (
                    <div className="p-4 bg-brasa/10 rounded-2xl border border-brasa/10 space-y-3">
                      <p className="text-[10px] text-brasa font-black uppercase leading-relaxed">
                        Cancelaste tu plan. Seguís con {String(restaurant.subscription_plan ?? '').toUpperCase()} hasta el <span className="underline">{graceUntilShort}</span>.
                      </p>
                      <p className="text-[10px] text-gray-500 font-bold leading-snug">
                        Si querés seguir, volvé a suscribirte con tu tarjeta: no se te cobra nada hasta el {graceUntilShort}.
                      </p>
                      <button onClick={() => handleOpenPaymentForm(restaurant.subscription_plan!)} className="w-full py-2.5 text-[9px] font-black uppercase italic tracking-tighter rounded-xl bg-black text-white">
                        Volver a suscribirme 💳
                      </button>
                    </div>
                  )}
                  {inGracePeriod && !serviceActiveAfterCancel && (
                    <div className="p-4 bg-[#F0FAF6] rounded-2xl border border-[#E8F7F1]">
                      <p className="text-[10px] text-[#17A06D] font-black uppercase leading-relaxed">
                        Tu período activo es hasta el <span className="underline">{graceUntilFormatted}</span>.
                        A partir de esa fecha vas a poder cargar tu tarjeta para activar tu suscripción mensual.
                        El primer cobro será inmediato y luego se renueva todos los meses.
                      </p>
                    </div>
                  )}

                  {shownCard && (isActive || isPaused) && !inGracePeriod && (
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-2xl border border-gray-100">
                      <div className="w-9 h-9 rounded-lg bg-gray-900 flex items-center justify-center shrink-0">
                        <CreditCard size={16} className="text-white" />
                      </div>
                      <div className="leading-tight">
                        <p className="text-xs font-black text-gray-900 uppercase tracking-tight">
                          {cardBrandName(shownCard.brand)} ···· {shownCard.last4}
                        </p>
                        {shownCard.expMonth > 0 && (
                          <p className="text-[9px] text-gray-400 font-bold uppercase tracking-widest">
                            Vence {String(shownCard.expMonth).padStart(2, '0')}/{String(shownCard.expYear).slice(-2)}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col gap-2">
                    {isActive && !inGracePeriod && (
                      <button onClick={handleOpenUpdateCard} className="w-full py-2.5 text-[9px] font-black uppercase italic tracking-tighter rounded-xl bg-gray-50 text-gray-600 hover:bg-gray-100 transition-colors flex items-center justify-center gap-1.5">
                        <RefreshCw size={11} /> Cambiar Tarjeta
                      </button>
                    )}
                    {isPaused && !inGracePeriod && (
                      <button onClick={handleOpenUpdateCard} className="w-full py-2.5 text-[9px] font-black uppercase italic tracking-tighter rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 flex items-center justify-center gap-1.5">
                        <CreditCard size={11} /> Cambiar Tarjeta
                      </button>
                    )}
                    {(isCancelled || isPaused) && !inGracePeriod && (
                      <button onClick={() => handleOpenPaymentForm(restaurant.subscription_plan!)} className="w-full py-2.5 text-[9px] font-black uppercase italic tracking-tighter rounded-xl bg-black text-white">
                        Re-activar Suscripción 💳
                      </button>
                    )}
                    {isActive && (
                      <button onClick={() => setShowCancelConfirm(true)} className="w-full py-2.5 text-[9px] font-black uppercase italic tracking-tighter rounded-xl bg-alert/10 text-alert hover:bg-alert/10 transition-colors">
                        Cancelar Plan
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="py-12 border-2 border-dashed border-gray-50 rounded-[2rem] text-center">
                  <p className="text-[10px] font-black text-fresco uppercase italic">Elegí un plan para comenzar tus 14 días gratis</p>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* PLANES */}
        <section className="bg-white rounded-[2rem] border border-gray-100 shadow-sm p-6 md:p-8">
          <div className="mb-6 border-b border-gray-100 pb-6">
            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Cambiar Plan</p>
            <h2 className="text-2xl font-black text-gray-900 uppercase italic tracking-tighter mt-1">Planes Disponibles</h2>
            <p className="text-[11px] text-gray-400 font-bold mt-1">Podés subir o bajar de plan cuando quieras y el cambio es inmediato. Si subís, pagás hoy la diferencia por los días que faltan para tu próximo cobro; si faltan 5 días o menos, no pagás nada hasta ese cobro.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PLANS.map((plan) => {
              const isCurrent = restaurant.subscription_plan === plan.id;
              const needsPayment = isCurrent && (isTrialing || isCancelled);

              const borderColor = isCurrent
                ? plan.id === 'light' ? 'border-gray-900' : plan.id === 'go' ? 'border-fresco' : 'border-fresco'
                : 'border-gray-100';

              return (
                <div key={plan.id} className={`rounded-[1.5rem] p-6 border-2 flex flex-col relative bg-white ${borderColor}`}>
                  {isCurrent && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-[8px] font-black px-3 py-1 rounded-full uppercase tracking-widest">
                      Plan Actual
                    </span>
                  )}
                  {plan.badge && !isCurrent && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-fresco text-white text-[8px] font-black px-3 py-1 rounded-full uppercase tracking-widest">
                      {plan.badge}
                    </span>
                  )}

                  <div className="mb-4">
                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{plan.tagline}</p>
                    <h3 className="text-2xl font-black text-gray-900 italic tracking-tighter mt-0.5">{plan.name}</h3>
                    <div className="mt-3">
                      <span className="line-through text-gray-400 text-sm font-medium">{formatARS(plan.originalPrice)}</span>
                      <p className="text-3xl font-black text-gray-900">
                        {formatARS(plan.price)}
                        <span className="text-sm text-gray-400 font-bold"> /mes</span>
                      </p>
                    </div>
                  </div>

                  <ul className="space-y-2 mb-6 flex-1">
                    {plan.features.map((f, i) => (
                      <li key={i} className={`flex items-center gap-2 text-[11px] font-bold ${f.included ? 'text-gray-700' : 'text-gray-300'}`}>
                        {f.included
                          ? <Check size={12} className="text-fresco shrink-0" />
                          : <X size={12} className="text-gray-300 shrink-0" />
                        }
                        {f.text}
                      </li>
                    ))}
                  </ul>

                  {isCurrent && isActive && (
                    <div className="w-full py-3 bg-gray-50 text-gray-500 rounded-xl text-[10px] font-black uppercase tracking-widest text-center border border-gray-100">
                      Plan Activo ✓
                    </div>
                  )}
                  {isCurrent && isTrialing && (!!restaurant.mp_preapproval_id || !!restaurant.mp_card_id) && (
                    <div className="w-full py-3 bg-[#F0FAF6] text-fresco rounded-xl text-[9px] font-black uppercase tracking-widest text-center border border-[#E8F7F1] px-2 leading-relaxed">
                      Pago configurado ✓ · Primer cobro el {getChargeDate()}
                    </div>
                  )}
                  {isCurrent && needsPayment && !inGracePeriod && !(isTrialing && (!!restaurant.mp_preapproval_id || !!restaurant.mp_card_id)) && (
                    <button onClick={() => handleOpenPaymentForm(plan.id)} className="w-full py-3 bg-black text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-gray-900 transition-colors">
                      Configurar Pago 💳
                    </button>
                  )}
                  {isCurrent && canResubscribe && (
                    <button onClick={() => handleOpenPaymentForm(plan.id)} className="w-full py-3 bg-black text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-gray-900 transition-colors">
                      Volver a suscribirme 💳
                    </button>
                  )}
                  {isCurrent && resubscribed && (
                    <div className="w-full py-3 bg-gray-50 text-gray-500 rounded-xl text-[10px] font-black uppercase tracking-widest text-center border border-gray-100">
                      Plan Activo ✓
                    </div>
                  )}
                  {isCurrent && needsPayment && inGracePeriod && !serviceActiveAfterCancel && !resubscribed && (
                    <div className="w-full py-3 bg-[#F0FAF6] text-fresco rounded-xl text-[9px] font-black uppercase tracking-widest text-center border border-[#E8F7F1] px-2 leading-relaxed">
                      Disponible desde el {graceUntilFormatted}
                    </div>
                  )}
                  {!isCurrent && !inGracePeriod && (
                    <button
                      onClick={() => {
                        if (!restaurant.subscription_plan) { handleActivatePlan(plan.id); }
                        else if (isActive || isTrialing) { handleChangePlan(plan.id); }
                        else { handleOpenPaymentForm(plan.id); }
                      }}
                      disabled={processingPlan !== null}
                      className="w-full py-3 border border-gray-200 text-gray-600 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-gray-50 hover:border-gray-900 hover:text-gray-900 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {processingPlan === plan.id
                        ? <Loader2 size={13} className="animate-spin" />
                        : restaurant.subscription_plan ? `Cambiar a ${plan.name}` : `Activar ${plan.name}`
                      }
                    </button>
                  )}
                  {!isCurrent && canResubscribe && (
                    <button
                      onClick={() => handleOpenPaymentForm(plan.id)}
                      disabled={processingPlan !== null}
                      className="w-full py-3 border border-gray-200 text-gray-600 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-gray-50 hover:border-gray-900 hover:text-gray-900 transition-all disabled:opacity-50"
                    >
                      Volver con {plan.name}
                    </button>
                  )}
                  {!isCurrent && resubscribed && (
                    <button
                      onClick={() => handleChangePlan(plan.id)}
                      disabled={processingPlan !== null}
                      className="w-full py-3 border border-gray-200 text-gray-600 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-gray-50 hover:border-gray-900 hover:text-gray-900 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {processingPlan === plan.id ? <Loader2 size={13} className="animate-spin" /> : `Cambiar a ${plan.name}`}
                    </button>
                  )}
                  {!isCurrent && inGracePeriod && !serviceActiveAfterCancel && !resubscribed && (
                    <div className="w-full py-3 bg-gray-50 text-gray-400 rounded-xl text-[9px] font-black uppercase tracking-widest text-center border border-gray-100">
                      Disponible desde el {graceUntilFormatted}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <p className="text-center text-[9px] text-gray-300 font-bold uppercase tracking-widest mt-6">
            ✓ 14 días gratis en todos los planes · Sin permanencia · Facturación en ARS
          </p>
        </section>

        {/* FORMULARIO DE PAGO INLINE */}
        {showPaymentForm && paymentPlan && (
          <div ref={paymentFormRef}>
            <PaymentForm
              plan={paymentPlan}
              userId={userId!}
              userEmail={profile.email}
              mode={paymentMode}
              mpPreapprovalId={restaurant.mp_preapproval_id ?? undefined}
              inline={true}
              currentCard={paymentMode === 'update-card' ? linkedCard : null}
              chargesNow={isPaused}
              resubscribe={canResubscribe}
              prorateToken={canResubscribe && resubQuote(paymentPlan).amountToday > 0}
              subtitle={canResubscribe ? (() => {
                const q = resubQuote(paymentPlan);
                const monthly = `${formatARS(prices[paymentPlan] ?? 0)}/mes desde el ${graceUntilShort}`;
                return q.amountToday > 0 ? `Hoy: ${formatARS(q.amountToday)} de diferencia · ${monthly}` : `Hoy no pagás nada · ${monthly}`;
              })() : undefined}
              onSuccess={handlePaymentSuccess}
              onChargeFailed={refreshRestaurantData}
              onClose={() => setShowPaymentForm(false)}
            />
          </div>
        )}

        {/* HISTORIAL */}
        <section className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <FileText size={18} className="text-gray-400" />
            <h2 className="font-bold text-lg text-gray-900 uppercase italic tracking-tighter">Historial de Facturación</h2>
          </div>
          {payments.length === 0 ? (
            <div className="py-10 text-center border-2 border-dashed border-gray-50 rounded-2xl">
              <p className="text-[10px] font-black text-gray-300 uppercase italic">No se registran facturas anteriores</p>
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {payments.map((p) => {
                const ok = p.status === 'approved';
                const label = ok ? 'Aprobado' : p.status === 'rejected' ? 'Rechazado' : p.status === 'refunded' ? 'Reembolsado' : p.status === 'charged_back' ? 'Contracargo' : 'Cancelado';
                return (
                  <li key={p.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-black text-gray-900">
                        {new Date(p.paid_at).toLocaleDateString("es-AR", { timeZone: AR_TZ, day: "numeric", month: "long", year: "numeric" })}
                      </p>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">
                        {p.plan ? `Plan ${p.plan.toUpperCase()}` : 'Suscripción'}
                      </p>
                      {p.status === 'rejected' && p.status_detail && (
                        <p className="text-[10px] text-alert/80 font-bold mt-1 leading-snug">{friendlyChargeError(p.status_detail)}</p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-black text-gray-900">{p.amount !== null ? formatARS(Number(p.amount)) : '—'}</p>
                      <p className={`text-[10px] font-black uppercase ${ok ? 'text-fresco' : 'text-alert'}`}>{label}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

      </div>
    </>
  );
}

export default function PlanPage() {
  return (
    <Suspense fallback={null}>
      <PlanContent />
    </Suspense>
  );
}
