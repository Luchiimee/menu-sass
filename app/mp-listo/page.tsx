// Vuelta de Mercado Pago cuando la conexión se inició desde la app de Android
// (/api/mp/connect-link → MP → /api/mp/callback → acá). Solo muestra el resultado y un
// botón para volver a la app, que al volver a primer plano vuelve a consultar el estado.

const REASONS: Record<string, string> = {
  denied: 'Cancelaste el permiso en Mercado Pago.',
  expired: 'El link venció. Volvé a la app y tocá Conectar de nuevo.',
  state: 'El link ya se usó o venció. Volvé a la app y tocá Conectar de nuevo.',
  plan: 'Mercado Pago es de los planes GO y Plus.',
  no_disponible: 'Mercado Pago todavía no está disponible para tu cuenta.',
};

export const metadata = { title: 'Mercado Pago · Snappy', robots: { index: false } };

export default async function MpListo({ searchParams }: { searchParams: Promise<{ mp?: string; reason?: string }> }) {
  const { mp, reason } = await searchParams;
  const ok = mp === 'connected';
  const detail = ok ? 'Ya podés volver a Snappy: tus clientes van a poder pagar con Mercado Pago cuando actives el cobro.'
    : (reason && REASONS[reason]) || 'No pudimos conectar tu cuenta. Volvé a la app y probá de nuevo.';
  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-[#F5F5EF]">
      <div className="max-w-sm w-full bg-white rounded-3xl border border-[#E6E6DC] p-8 text-center space-y-4">
        <div className={`mx-auto w-14 h-14 rounded-2xl flex items-center justify-center text-2xl ${ok ? 'bg-[#E8F7F1]' : 'bg-red-50'}`}>{ok ? '✓' : '!'}</div>
        <h1 className="text-xl font-black text-[#15160E]">{ok ? 'Cuenta conectada' : 'No se pudo conectar'}</h1>
        <p className="text-sm text-[#86877B]">{detail}</p>
        <a href="intent://#Intent;package=uno.snappy.app;end" className="block w-full py-3 rounded-2xl bg-[#1BB179] text-[#07402C] font-bold">Volver a Snappy</a>
        <p className="text-[11px] text-[#86877B]">Si el botón no abre la app, cerrá esta pestaña.</p>
      </div>
    </main>
  );
}
