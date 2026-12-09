'use client';

import { useEffect, useRef, useState } from 'react';
import { X, Shield, CreditCard, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { PLAN_PRICES, formatARS, isPlanId } from '@/lib/plans';

interface PaymentFormProps {
  plan: string;
  userId: string;
  userEmail: string;
  mode?: 'subscribe' | 'update-card';
  mpPreapprovalId?: string;
  inline?: boolean;
  currentCard?: { brand: string; last4: string; expMonth: number; expYear: number } | null;
  // Cuenta pausada: al guardar la tarjeta se intenta el cobro ahora (reactivación). Solo cambia el aviso.
  chargesNow?: boolean;
  // Texto bajo el título (p. ej. al volver a suscribirse: cuánto hoy y desde cuándo el mensual). Sin él, el de siempre.
  subtitle?: string;
  // Volver a suscribirse tras cancelar (con días pagos): cambia título y botón.
  resubscribe?: boolean;
  // Volver con un plan más caro: además se arma un segundo token (misma tarjeta, con CVV) para pagar la diferencia.
  prorateToken?: boolean;
  onSuccess: () => void;
  onChargeFailed?: () => void;
  onClose: () => void;
}

declare global {
  interface Window { MercadoPago: any; }
}

export default function PaymentForm({
  plan,
  userId,
  userEmail,
  mode = 'subscribe',
  mpPreapprovalId,
  inline = false,
  currentCard = null,
  chargesNow = false,
  subtitle,
  resubscribe = false,
  prorateToken: wantsProrateToken = false,
  onSuccess,
  onChargeFailed,
  onClose,
}: PaymentFormProps) {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cardholderName, setCardholderName] = useState('');
  const [docNumber, setDocNumber] = useState('');
  const mpRef = useRef<any>(null);
  const fieldsReady = useRef(false);
  const amount = isPlanId(plan) ? PLAN_PRICES[plan] : 0;

  useEffect(() => {
    if (window.MercadoPago) { initMP(); return; }

    const existing = document.getElementById('mp-sdk') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', initMP);
      return () => existing.removeEventListener('load', initMP);
    }

    const script = document.createElement('script');
    script.id = 'mp-sdk';
    script.src = 'https://sdk.mercadopago.com/js/v2';
    script.onload = initMP;
    document.body.appendChild(script);
  }, []);

  const initMP = () => {
    if (fieldsReady.current) return;
    fieldsReady.current = true;

    const mp = new window.MercadoPago(process.env.NEXT_PUBLIC_MERCADO_PAGO_PUBLIC_KEY!, { locale: 'es-AR' });
    mpRef.current = mp;

    const style = { color: '#111827', fontSize: '14px', fontWeight: '600', placeholderColor: '#9CA3AF' };
    mp.fields.create('cardNumber',     { placeholder: '1234 5678 9012 3456', style }).mount('mp-cardNumber');
    mp.fields.create('expirationDate', { placeholder: 'MM/AA', style }).mount('mp-expiration');
    mp.fields.create('securityCode',   { placeholder: 'CVV', style }).mount('mp-securityCode');
    setLoading(false);
  };

  const isUpdateCardMode = mode === 'update-card';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mpRef.current || submitting) return;
    setSubmitting(true);
    try {
      const token = await mpRef.current.fields.createCardToken({
        cardholderName,
        identificationType: 'DNI',
        identificationNumber: docNumber,
      });

      // Segundo token de la misma tarjeta para el cobro único de la diferencia (cada token sirve una sola vez)
      let prorateTokenId: string | undefined;
      if (wantsProrateToken) {
        try {
          const t2 = await mpRef.current.fields.createCardToken({ cardholderName, identificationType: 'DNI', identificationNumber: docNumber });
          prorateTokenId = t2?.id;
        } catch { /* sin segundo token: el servidor lo informa */ }
      }

      // Otro token más para dejar la tarjeta guardada en Mercado Pago: así, al subir de plan, solo se pide el CVV
      let saveCardTokenId: string | undefined;
      if (!isUpdateCardMode) {
        try {
          const t3 = await mpRef.current.fields.createCardToken({ cardholderName, identificationType: 'DNI', identificationNumber: docNumber });
          saveCardTokenId = t3?.id;
        } catch { /* sin él, al subir de plan se pide la tarjeta completa */ }
      }

      const endpoint = '/api/subscriptions/save-card';
      const body = {
        token: token.id, email: userEmail, planId: plan, prorateToken: prorateTokenId, saveCardToken: saveCardTokenId,
        // Solo para mostrar la tarjeta en el panel (el servidor lo valida: 4 dígitos o se ignora)
        cardLast4: typeof token?.last_four_digits === 'string' ? token.last_four_digits : undefined,
      };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al procesar');

      if (data.charged === false) {
        // Tarjeta guardada OK, pero el cobro de reactivación no se pudo procesar.
        // Dejamos el formulario abierto (no llamamos a onSuccess) para que pueda
        // cargar otra tarjeta de inmediato, sin recargar la página. Sí refrescamos
        // el estado del restaurante (subscription_status ya cambió a 'paused' en DB)
        // para que el resto de la pantalla lo refleje.
        // Mostramos el motivo real de MP (ej: el banco pide autorización),
        // no un genérico de "falta de fondos".
        toast.error(data.chargeError || 'No se pudo procesar el pago. Probá con otra tarjeta.', { duration: 8000 });
        onChargeFailed?.();
        return;
      }

      if (data.resubscribed) {
        const day = data.firstChargeDate
          ? new Date(data.firstChargeDate).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' })
          : 'tu próximo cobro';
        const extra = data.prorateCharged
          ? ` Se cobró ${formatARS(data.amountToday)} de diferencia.`
          : data.pending ? ` La diferencia de ${formatARS(data.amountToday)} se cobra en los próximos días.` : '';
        toast.success(`¡Listo, te volviste a suscribir!${extra} Tu próximo cobro es el ${day}.`, { duration: 8000 });
        onSuccess();
        return;
      }

      toast.success(data.charged === true
        ? '¡Suscripción reactivada!'
        : mode === 'update-card'
          ? '¡Tarjeta actualizada correctamente!'
          : '¡Suscripción activada! Los primeros 14 días son gratis.'
      );
      onSuccess();
    } catch (err: any) {
      toast.error(err.message || 'Error al procesar el pago');
    } finally {
      setSubmitting(false);
    }
  };

  const isUpdateCard = mode === 'update-card';
  const fieldClass = "w-full px-4 bg-gray-50 rounded-xl border border-transparent focus-within:border-black focus-within:bg-white transition-all h-[46px] flex items-center";
  const inputClass = "w-full px-4 py-3 bg-gray-50 rounded-xl text-sm font-semibold border border-transparent focus:border-black focus:bg-white outline-none transition-all";
  const labelClass = "text-[9px] font-black text-gray-400 uppercase tracking-widest block mb-1.5";

  const inner = (
      <div className={`bg-white ${inline ? 'rounded-[2rem] border border-gray-100 shadow-sm w-full' : 'rounded-[2rem] w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200'}`}>

        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <div>
            <h2 className="font-black text-lg uppercase italic tracking-tighter text-gray-900">
              {isUpdateCard ? 'Nueva Tarjeta' : resubscribe ? `Volver con Plan ${plan.toUpperCase()}` : `Activar Plan ${plan.toUpperCase()}`}
            </h2>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-0.5">
              {isUpdateCard
                ? 'Ingresá tu nueva tarjeta de pago'
                : subtitle ?? `${formatARS(amount)} / mes · 14 días gratis`}
            </p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-xl transition-colors">
            <X size={16} />
          </button>
        </div>

        {isUpdateCard && currentCard && (
          <div className="px-6 pt-5">
            <p className={labelClass}>Tarjeta actual</p>
            <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-2xl border border-gray-100">
              <div className="w-9 h-9 rounded-lg bg-gray-900 flex items-center justify-center shrink-0">
                <CreditCard size={16} className="text-white" />
              </div>
              <div className="leading-tight">
                <p className="text-xs font-black text-gray-900 uppercase tracking-tight">
                  {currentCard.brand} ···· {currentCard.last4}
                </p>
                <p className="text-[9px] text-gray-400 font-bold uppercase tracking-widest">
                  Vence {String(currentCard.expMonth).padStart(2, '0')}/{String(currentCard.expYear).slice(-2)}
                </p>
              </div>
            </div>
            <p className="text-[10px] text-gray-400 font-semibold mt-2 px-1">
              Esta tarjeta será reemplazada al guardar una nueva.
            </p>
            <p className="text-[10px] text-gray-400 font-semibold mt-1 px-1">
              {chargesNow
                ? 'Tu cuenta está pausada: al guardar la tarjeta nueva se intenta el cobro de tu plan ahora.'
                : 'No se te cobra nada ahora: desde tu próximo cobro se usará la tarjeta nueva.'}
            </p>
            <p className="text-[10px] text-gray-400 font-semibold mt-1 px-1">
              Mercado Pago puede enviarte un mail avisando que tu suscripción anterior fue cancelada. Es normal: tu plan en Snappy sigue activo.
            </p>
          </div>
        )}

        <div className="relative">
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-white z-10 py-16">
              <Loader2 className="animate-spin text-gray-300" size={28} />
            </div>
          )}
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
              <label className={labelClass}>Número de tarjeta</label>
              <div id="mp-cardNumber" className={fieldClass} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Vencimiento</label>
                <div id="mp-expiration" className={fieldClass} />
              </div>
              <div>
                <label className={labelClass}>CVV</label>
                <div id="mp-securityCode" className={fieldClass} />
              </div>
            </div>
            <div>
              <label className={labelClass}>Nombre del titular</label>
              <input type="text" value={cardholderName} onChange={(e) => setCardholderName(e.target.value.toUpperCase())} placeholder="COMO APARECE EN LA TARJETA" className={inputClass} required />
            </div>
            <div>
              <label className={labelClass}>DNI del titular</label>
              <input type="text" value={docNumber} onChange={(e) => setDocNumber(e.target.value)} placeholder="12345678" className={inputClass} required />
            </div>
            <button type="submit" disabled={submitting || loading} className="w-full py-3.5 bg-black text-white rounded-xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-gray-900 transition-colors disabled:opacity-50">
              {submitting
                ? <Loader2 className="animate-spin" size={14} />
                : <><CreditCard size={14} /> {isUpdateCard ? 'Guardar Tarjeta' : resubscribe ? 'Volver a suscribirme' : 'Activar Suscripción'}</>
              }
            </button>
          </form>
        </div>

        <div className="px-6 pb-6 flex items-center gap-2 justify-center">
          <Shield size={12} className="text-gray-300" />
          <p className="text-[9px] font-bold text-gray-300 uppercase tracking-widest">Pago seguro procesado por Mercado Pago</p>
        </div>

      </div>
  );

  if (inline) return inner;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      {inner}
    </div>
  );
}
