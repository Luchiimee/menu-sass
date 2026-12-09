'use client';

// Pide los datos mínimos para un COBRO ÚNICO con tarjeta (la diferencia al subir de plan): Mercado Pago exige el
// código de seguridad en cada cobro de este tipo y no se guarda nunca.
//   - Con la tarjeta guardada (savedCardId): solo el código de seguridad.
//   - Sin tarjeta guardada: número, vencimiento, código, titular y DNI.
// El padre llama a ref.current.getToken() y manda ese token al servidor (un solo uso).

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

declare global {
  interface Window { MercadoPago: any; }
}

export type CardTokenInputHandle = { getToken: () => Promise<string> };

type Props = {
  savedCardId?: string | null;
  savedCardLabel?: string | null; // p. ej. "Mastercard ···· 8360"
};

const CardTokenInput = forwardRef<CardTokenInputHandle, Props>(function CardTokenInput({ savedCardId, savedCardLabel }, ref) {
  const [ready, setReady] = useState(false);
  const [name, setName] = useState('');
  const [doc, setDoc] = useState('');
  const mpRef = useRef<any>(null);
  const fieldsRef = useRef<any[]>([]);
  const full = !savedCardId;
  const idp = useRef(`ct${Math.random().toString(36).slice(2, 8)}`).current;

  useEffect(() => {
    let cancelled = false;
    const init = () => {
      if (cancelled || mpRef.current) return;
      const mp = new window.MercadoPago(process.env.NEXT_PUBLIC_MERCADO_PAGO_PUBLIC_KEY!, { locale: 'es-AR' });
      mpRef.current = mp;
      const style = { color: '#111827', fontSize: '14px', fontWeight: '600', placeholderColor: '#9CA3AF' };
      if (full) {
        fieldsRef.current.push(mp.fields.create('cardNumber', { placeholder: '1234 5678 9012 3456', style }).mount(`${idp}-number`));
        fieldsRef.current.push(mp.fields.create('expirationDate', { placeholder: 'MM/AA', style }).mount(`${idp}-exp`));
      }
      fieldsRef.current.push(mp.fields.create('securityCode', { placeholder: 'CVV', style }).mount(`${idp}-cvv`));
      setReady(true);
    };
    if (window.MercadoPago) init();
    else {
      let script = document.getElementById('mp-sdk') as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement('script');
        script.id = 'mp-sdk';
        script.src = 'https://sdk.mercadopago.com/js/v2';
        document.body.appendChild(script);
      }
      script.addEventListener('load', init);
    }
    return () => {
      cancelled = true;
      for (const f of fieldsRef.current) { try { f?.unmount?.(); } catch { /* ya desmontado */ } }
      fieldsRef.current = [];
      mpRef.current = null;
    };
  }, [full, idp]);

  useImperativeHandle(ref, () => ({
    getToken: async () => {
      if (!mpRef.current) throw new Error('Todavía se está cargando el formulario de la tarjeta.');
      const t = full
        ? await mpRef.current.fields.createCardToken({ cardholderName: name, identificationType: 'DNI', identificationNumber: doc })
        : await mpRef.current.fields.createCardToken({ cardId: savedCardId });
      if (!t?.id) throw new Error('Revisá los datos de la tarjeta.');
      return String(t.id);
    },
  }), [full, name, doc, savedCardId]);

  const fieldClass = 'w-full px-4 bg-white rounded-xl border border-gray-200 h-[44px] flex items-center';
  const inputClass = 'w-full px-4 py-2.5 bg-white rounded-xl text-sm font-semibold border border-gray-200 outline-none focus:border-black';
  const labelClass = 'text-[9px] font-black text-gray-400 uppercase tracking-widest block mb-1';

  return (
    <div className="relative space-y-3">
      {!ready && <div className="absolute inset-0 flex items-center justify-center bg-white/80 z-10"><Loader2 className="animate-spin text-gray-300" size={20} /></div>}
      {full ? (
        <>
          <div><label className={labelClass}>Número de tarjeta</label><div id={`${idp}-number`} className={fieldClass} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelClass}>Vencimiento</label><div id={`${idp}-exp`} className={fieldClass} /></div>
            <div><label className={labelClass}>CVV</label><div id={`${idp}-cvv`} className={fieldClass} /></div>
          </div>
          <div><label className={labelClass}>Nombre del titular</label><input value={name} onChange={(e) => setName(e.target.value.toUpperCase())} placeholder="COMO APARECE EN LA TARJETA" className={inputClass} /></div>
          <div><label className={labelClass}>DNI del titular</label><input value={doc} onChange={(e) => setDoc(e.target.value)} placeholder="12345678" className={inputClass} /></div>
        </>
      ) : (
        <div>
          <label className={labelClass}>Código de seguridad{savedCardLabel ? ` de tu ${savedCardLabel}` : ''}</label>
          <div id={`${idp}-cvv`} className={`${fieldClass} max-w-[140px]`} />
        </div>
      )}
    </div>
  );
});

export default CardTokenInput;
