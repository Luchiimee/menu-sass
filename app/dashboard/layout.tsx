'use client';

import { useState, useEffect, Suspense } from 'react';
import { friendlyChargeError } from '@/lib/chargeErrors';
import Link from 'next/link';
import Script from 'next/script';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { createBrowserClient } from '@supabase/ssr';
import {
    LayoutDashboard, Palette, ShoppingBag, Settings, LogOut, Store,
    LayoutTemplate, UtensilsCrossed, AlertTriangle, BarChart3, TrendingUp, ArrowRight,
    ChevronLeft, ChevronRight, Headset, ShieldCheck, Bell, Zap, X, Clock, Lock, CalendarCheck, HelpCircle, Phone, Wallet, PlayCircle
} from 'lucide-react';

import MobileNav from '@/components/MobileNav';
import OrderListener from '@/components/OrderListener';
import StaleShiftPrompt from '@/components/dashboard/StaleShiftPrompt';
import { isAdminEmail, hasAdminSnappyAccess, hasBetaAccess } from '@/lib/access';
import { trialDaysLeft, isTrialBlocking } from '@/lib/trial';
import { trialBaseDate } from '@/lib/trialBase';
import { inPaymentGrace } from '@/lib/paymentGrace';
import { useKeepSession } from '@/lib/keepSession';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
  useKeepSession(supabase);

  const [isLoading, setIsLoading] = useState(true);
  const [profileData, setProfileData] = useState<any>(null); 
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Leer preferencia guardada (sin SSR flash)
  useEffect(() => {
    const stored = localStorage.getItem('sidebar-collapsed');
    if (stored !== null) setIsCollapsed(stored === 'true');
  }, []);

  const toggleSidebar = () => {
    const next = !isCollapsed;
    setIsCollapsed(next);
    localStorage.setItem('sidebar-collapsed', String(next));
  };
  const [isAdmin, setIsAdmin] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeMsg, setUpgradeMsg] = useState("");
  const [showRentabilidadModal, setShowRentabilidadModal] = useState(false);

  const [restaurant, setRestaurant] = useState<any>({
    name: 'Cargando...',      
    plan: null,    
    status: 'trialing', 
    logo_url: null,
    created_at: null,
    trial_base_at: null,
  });

// --- CARGA DE DATOS ---
  const loadData = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
setIsAdmin(isAdminEmail(session.user.email));
setUserEmail(session.user.email?.toLowerCase() ?? '');
      const [restRes, profileRes] = await Promise.all([
        supabase.from('restaurants').select('*').eq('user_id', session.user.id).maybeSingle(),
        fetch(`/api/profile?userId=${session.user.id}`).then(r => r.json()).catch(() => ({ profile: null }))
      ]);

      const metadata = session.user.user_metadata;
      const profile = profileRes.profile;
      const rest = restRes.data;

      // 🚀 MEJORA: Buscamos el teléfono en la tabla O en los metadatos de Google/Registro
      const phoneExists = profile?.phone || metadata.phone || metadata.whatsapp;

      // Seteamos el perfil mezclando los datos de la tabla con el teléfono encontrado
      setProfileData({
        ...profile,
        phone: phoneExists 
      });

      

      const displayName = profile?.first_name || metadata.full_name?.split(' ')[0] || rest?.name || "Mi Local";

      setRestaurant({
          ...(rest || {}),
          name: displayName,
          plan: rest?.subscription_plan || null,
          status: rest?.subscription_status || 'trialing',
          grace_period_until: rest?.grace_period_until || null,
          payment_grace_until: rest?.payment_grace_until || null,
          // La prueba cuenta desde el registro: la fecha más antigua entre el perfil y el local (lib/trialBase)
          trial_base_at: trialBaseDate(profile?.created_at, rest?.created_at, session.user.created_at)?.toISOString() ?? null,
      });
      
      setIsLoading(false);
    } catch (error) {
      console.error("Error cargando datos del layout:", error);
    }
  };

  useEffect(() => {
    loadData();
    
    // Escuchamos actualizaciones de perfil para recargar los banners
    window.addEventListener('profile-updated', loadData);
    return () => { 
      window.removeEventListener('profile-updated', loadData); 
    };
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.replace('/login');
  };

  // --- LÓGICA DE TIEMPOS (TRIAL) ---
  // Regla única de la prueba (lib/trial): termina a las 00:00 hora Argentina del día 15 desde el
  // alta. Un local con tarjeta (mp_card_id) y trial_ends_at, o sea con cobro programado, no se bloquea.
  const trialNow = new Date();
  const daysLeft = trialDaysLeft(restaurant.trial_base_at, trialNow);
  const hasActivePayment = restaurant.status === 'authorized' || restaurant.status === 'active';
  const isTrialExpired = !hasActivePayment && isTrialBlocking({
    status: restaurant.status,
    createdAt: restaurant.trial_base_at,
    // Cobro programado: tarjeta para el cron (modelo viejo) o suscripción de MP con el primer cobro al terminar la prueba
    mpCardId: restaurant.mp_card_id || restaurant.mp_preapproval_id,
    trialEndsAt: restaurant.trial_ends_at,
    now: trialNow,
  });
  const onPlanPage = pathname === '/dashboard/plan';

  // Ventana de gracia: si existe y es futura, nunca bloqueamos
  const inGracePeriod = !!(
    restaurant.grace_period_until &&
    new Date(restaurant.grace_period_until) > new Date()
  );

  const trialExpired = isTrialExpired && !onPlanPage && !isAdmin && !inGracePeriod;
  const showTrialWarning = daysLeft <= 4 && daysLeft > 0 && restaurant.status === 'trialing' && !hasActivePayment && !onPlanPage && !isAdmin;
  // Cobro fallido con margen vigente (lib/paymentGrace): el panel sigue usable, con el aviso de abajo
  const inPayGrace = inPaymentGrace({ subscription_status: restaurant.status, payment_grace_until: restaurant.payment_grace_until }, new Date());
  const payGraceUntilText = restaurant.payment_grace_until
    ? new Date(restaurant.payment_grace_until).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' })
    : '';
  const isPausedBlocked = restaurant.status === 'paused' && !onPlanPage && !isAdmin && !inGracePeriod && !inPayGrace;
  const isCancelledBlocked = restaurant.status === 'cancelled' && !onPlanPage && !isAdmin && !inGracePeriod;
  const isBlocked = trialExpired || isPausedBlocked || isCancelledBlocked;
  const missingPhone = !profileData?.phone;
  const noPlan = !restaurant.plan;

// Usuarios con acceso anticipado a Rentabilidad y Caja independientemente de su plan.
const userHasBetaAccess = hasBetaAccess(userEmail);
const userHasAdminSnappyAccess = hasAdminSnappyAccess(userEmail);

const menuItems = [
  { 
      name: 'Inicio', 
      href: '/dashboard', 
      icon: LayoutDashboard, 
      locked: isTrialExpired, 
      msg: "Tu prueba venció. Activá un plan para volver al inicio. 🚀" 
  },
  { 
      name: 'Personalizar', 
      href: '/dashboard/personalizar', 
      icon: Palette, 
      locked: noPlan || isTrialExpired, 
      msg: "Elegí un plan para empezar a diseñar tu menú. 🎨"
  },
  { 
      name: 'Plantillas', 
      href: '/dashboard/templates', 
      icon: LayoutTemplate, 
      locked: noPlan || isTrialExpired,
      msg: "Activá un plan para acceder a nuestras plantillas premium. 📐" 
  },
  { 
      name: 'Mis Productos', 
      href: '/dashboard/products', 
      icon: UtensilsCrossed, 
      locked: noPlan || isTrialExpired,
      msg: "Necesitás un plan activo para cargar tus productos. 🍕" 
  },
  {
      name: 'Caja',
      href: '/dashboard/analytics',
      icon: BarChart3,
      locked: (restaurant.plan !== 'plus' && !userHasBetaAccess) || isTrialExpired,
      msg: "La sección de Caja es exclusiva del Plan PLUS. 💎"
  },
  {
      name: 'Rentabilidad',
      href: '/dashboard/rentabilidad',
      icon: TrendingUp,
      // Light: siempre bloqueado. GO: bloqueado salvo beta access. Plus: liberado.
      locked: restaurant.plan !== 'plus' && !(restaurant.plan === 'go' && userHasBetaAccess),
      msg: ""
  },
  {
      name: 'Pedidos',
      href: '/dashboard/orders',
      icon: ShoppingBag,
      locked: (restaurant.plan === 'light' || noPlan) || isTrialExpired, // 👈 Bloqueado en Light
      msg: "La gestión de pedidos requiere Plan GO o PLUS. 🚀"
  },
  {
      name: 'Pagos y delivery',
      href: '/dashboard/pagos',
      icon: Wallet,
      locked: (restaurant.plan !== 'go' && restaurant.plan !== 'plus') || isTrialExpired, // 👈 Bloqueado en Light
      msg: "La sección de Pagos y delivery requiere Plan GO o PLUS. 💳"
  },
  {
      name: 'Reservas', 
      href: '/dashboard/reservations', 
      icon: CalendarCheck, 
      locked: restaurant.plan !== 'plus' || isTrialExpired, // 👈 Bloqueado si no es PLUS
      msg: "La gestión de reservas requiere Plan PLUS. 💎" 
  },
  { name: 'SuperAdmin', href: '/admin/snappy', icon: ShieldCheck, locked: false },
  { name: 'Plan', href: '/dashboard/plan', icon: Zap, locked: false },
  { name: 'Tutoriales', href: '/dashboard/tutoriales', icon: PlayCircle, locked: false },
  {
      name: 'Configuración', 
      href: '/dashboard/settings', 
      icon: Settings, 
      locked: isTrialExpired, 
      msg: "Tu prueba venció. Activá un plan para acceder a la configuración. ⚙️" 
  },
];
  // --- RENDERIZADO DE BANNERS ---
  const renderBanners = () => {
    if (isLoading) return null;

    return (
      <div className="flex flex-col w-full">
        {/* 1. BANNER DE TELÉFONO (Prioridad Alta) */}
        {missingPhone && (
          <div className="bg-brasa text-white px-4 py-2 flex justify-between items-center text-[10px] sm:text-xs font-black uppercase tracking-widest z-[60] border-b border-black/5">
            <div className="flex items-center gap-2">
              <Phone size={14} fill="currentColor" />
              <span>Falta tu WhatsApp para enviarte avisos de ventas</span>
            </div>
            <Link href="/dashboard/plan?requirePhone=true" className="bg-white text-brasa px-3 py-1 rounded-lg hover:bg-brasa/10 transition shadow-sm">Cargar ahora</Link>
          </div>
        )}

        {/* 2. BANNER DE TRIAL EXPIRANDO */}
        {showTrialWarning && (
          <div className="bg-fresco text-white px-4 py-2.5 flex justify-between items-center text-xs font-bold shadow-lg z-[50] border-b border-white/10">
            <div className="flex items-center gap-2">
              <Clock size={16}/>
              <span>¡Atención! Te quedan <span className="underline">{daysLeft} días</span> de prueba gratis.</span>
            </div>
            <Link href="/dashboard/plan" className="bg-white text-fresco px-4 py-1.5 rounded-xl font-black uppercase text-[10px] hover:bg-[#F0FAF6] transition shadow-sm">Configurar Pago 💳</Link>
          </div>
        )}

        {/* 3. BANNER DE PAGO FALLIDO */}
        {restaurant.status === 'paused' && !isAdmin && !inGracePeriod && (
          <div className="bg-alert text-white px-4 py-2.5 flex justify-between items-center text-xs font-bold shadow-lg z-[50] border-b border-white/10">
            <div className="flex items-center gap-2">
              <AlertTriangle size={16}/>
              <span>
                {inPayGrace
                  ? `Tu pago falló. Tu menú sigue activo hasta el ${payGraceUntilText}; si no actualizás la tarjeta, se pausa.`
                  : 'Tu pago falló y la suscripción está pausada.'}{' '}
                {restaurant.last_charge_error ? friendlyChargeError(restaurant.last_charge_error) : 'Actualizá tu tarjeta para continuar.'}
              </span>
            </div>
            <Link href="/dashboard/plan" className="bg-white text-alert px-4 py-1.5 rounded-xl font-black uppercase text-[10px] hover:bg-alert/10 transition shadow-sm">Actualizar Tarjeta</Link>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col lg:flex-row h-screen bg-gray-100 font-sans text-gray-900 overflow-hidden">
      <OrderListener />
      <StaleShiftPrompt />

      <MobileNav 
        displayName={restaurant.name}
        displaySubtext={restaurant.plan ? `Plan ${restaurant.plan.toUpperCase()}` : 'Sin Plan'}
        logoUrl={restaurant.logo_url}
        isAdmin={isAdmin}
        onLogout={handleLogout}
      />

      <aside className={`hidden lg:flex ${isCollapsed ? 'w-20' : 'w-64'} bg-white border-r flex-col h-full z-100 transition-all duration-300 relative`}>
        <div className={`p-4 border-b flex items-center ${isCollapsed ? 'justify-center' : 'gap-3'}`}>
          <div className="bg-black text-white w-10 h-10 rounded-lg flex items-center justify-center overflow-hidden flex-shrink-0">
            {restaurant.logo_url ? <img src={restaurant.logo_url} alt="logo" className="w-full h-full object-cover" /> : <Store size={20} />}
          </div>
          {!isCollapsed && (
            <div className="flex flex-col overflow-hidden flex-1 min-w-0">
                <h2 className="font-bold text-sm leading-tight truncate capitalize text-gray-900">{restaurant.name}</h2>
                <p className={`text-[9px] font-black uppercase tracking-tighter mt-0.5 ${restaurant.plan === 'plus' ? 'text-fresco' : 'text-fresco'}`}>
                    {restaurant.plan ? `Plan ${restaurant.plan}` : 'Sin Activar'}
                </p>
            </div>
          )}
          <button
            onClick={toggleSidebar}
            title={isCollapsed ? 'Expandir menú' : 'Colapsar menú'}
            className="shrink-0 p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-all"
          >
            {isCollapsed ? <ChevronRight size={14} strokeWidth={2.5} /> : <ChevronLeft size={14} strokeWidth={2.5} />}
          </button>
        </div>
  <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
        {menuItems
    // 🚀 FILTRO DE SEGURIDAD: Solo mostramos SuperAdmin a quien puede entrar a /admin/snappy
    .filter(item => item.name !== 'SuperAdmin' || userHasAdminSnappyAccess)
    .map((item) => {
      const isActive = pathname === item.href;


            const isLockedByPlan = item.locked && (
              restaurant.plan !== 'plus' && item.name === 'Caja' ||
              restaurant.plan !== 'plus' && item.name === 'Reservas' ||
              (restaurant.plan === 'light' && item.name === 'Pedidos') ||
              (restaurant.plan !== 'go' && restaurant.plan !== 'plus' && item.name === 'Pagos y delivery') ||
              item.name === 'Rentabilidad'
            );

            // 2. ¿Debería ver el candado? 
            // Lo ve si es un usuario normal con trial vencido O si es una sección bloqueada por su plan actual.
            const shouldShowLock = (item.locked && !isAdmin) || isLockedByPlan;

            return (
              <Link
                key={item.name}
                href={(shouldShowLock && !isAdmin) ? '#' : item.href}
                title={isCollapsed ? item.name : undefined}
                onClick={(e) => {
                  if (shouldShowLock) {
                    if (item.name === 'Rentabilidad') {
                      if (!userHasBetaAccess) {
                        e.preventDefault();
                        setShowRentabilidadModal(true);
                      }
                    } else {
                      // El Admin puede entrar igual si quiere forzar la vista, pero le mostramos el aviso.
                      if (!isAdmin) e.preventDefault();
                      setUpgradeMsg(item.msg ?? "");
                      setShowUpgradeModal(true);
                    }
                  }
                }}
                className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-3 px-3'} py-2.5 rounded-xl text-xs font-bold transition-all 
                  ${shouldShowLock ? 'opacity-60 grayscale' : isActive ? 'bg-black text-white shadow-md' : 'text-gray-600 hover:bg-gray-50'}`}
              >
                <div className="relative">
                  <item.icon size={18} /> 
                  {/* Candado rojo: se muestra si la sección no corresponde al plan o si el trial venció */}
                  {shouldShowLock && (
                    <div className="absolute -top-1.5 -right-1.5 bg-alert text-white rounded-full p-0.5 border-2 border-white shadow-sm z-10">
                      <Lock size={8} fill="currentColor" />
                    </div>
                  )}
                </div>
                {!isCollapsed && (
                  <div className="flex items-center justify-between w-full">
                    <span>{item.name}</span>
                    {shouldShowLock && <Lock size={12} className="opacity-30" />}
                  </div>
                )}
              </Link>
            );
          })}
        </nav>

        <a
          href="https://wa.me/5492324313123"
          target="_blank"
          title={isCollapsed ? 'Soporte' : undefined}
          className={`flex items-center ${isCollapsed ? 'justify-center px-0' : 'gap-3 px-4'} py-3 text-gray-400 hover:text-green-600 transition-all group border-t border-gray-50 mt-4`}
        >
          <HelpCircle size={18} />
          {!isCollapsed && <span className="text-[10px] font-black uppercase italic tracking-tighter">Soporte</span>}
        </a>

        <div className="p-4 border-t mt-auto">
          <button onClick={handleLogout} className="flex items-center gap-3 px-3 py-2 w-full text-alert hover:bg-alert/10 rounded-lg text-[11px] font-bold">
            <LogOut size={18} /> {!isCollapsed && <span>Cerrar Sesión</span>}
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto relative bg-gray-50 flex flex-col pt-[calc(64px+env(safe-area-inset-top))] lg:pt-0">
        {renderBanners()}
        
        {/* BLOQUEO GLOBAL SI EL TRIAL EXPIRÓ */}
        <div className={`${pathname === '/dashboard/orders' ? 'p-2 lg:p-4' : 'p-4 lg:p-10'} w-full flex-1 relative transition-all duration-700 ${isBlocked ? 'blur-xl pointer-events-none opacity-40 select-none grayscale' : ''}`}>
          <Suspense fallback={<div>Cargando...</div>}>
            {children}
          </Suspense>
        </div>

        {/* BLOQUEO GLOBAL */}
        {isBlocked && (
          <div className="absolute inset-0 z-[200] flex items-center justify-center p-6 bg-black/20 backdrop-blur-md animate-in fade-in">
            <div className="bg-white p-10 rounded-[3.5rem] shadow-2xl border-2 border-alert/10 max-w-sm w-full text-center animate-in zoom-in-95">
              <div className="w-20 h-20 bg-alert/10 text-alert rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-inner">
                <AlertTriangle size={40} />
              </div>
              <h2 className="text-2xl font-black mb-3 uppercase italic text-gray-900 leading-none tracking-tighter">
                {trialExpired ? "Prueba Vencida" : isPausedBlocked ? "Pago Fallido" : "Plan Cancelado"}
              </h2>
              <p className="text-gray-500 text-xs leading-relaxed mb-8 font-bold uppercase tracking-tight">
                {trialExpired && "Tu período de prueba terminó. Elegí un plan para seguir gestionando tu local."}
                {isPausedBlocked && `${restaurant.last_charge_error ? friendlyChargeError(restaurant.last_charge_error) : 'No pudimos procesar tu pago.'} Actualizá tu tarjeta para continuar.`}
                {isCancelledBlocked && "Tu plan está cancelado. Suscribite nuevamente para volver a usar Snappy."}
              </p>
              <Link href="/dashboard/plan" className="block w-full py-5 bg-black text-white rounded-2xl font-black uppercase text-xs tracking-widest shadow-xl active:scale-95 transition-all">
                {trialExpired ? "CONFIGURAR PAGO AHORA 💳" : isPausedBlocked ? "RESOLVER PAGO 💳" : "ACTIVAR PLAN 💳"}
              </Link>
            </div>
          </div>
        )}
      </main>

      {/* MODAL DE UPGRADE SECCIONES BLOQUEADAS */}
      {showUpgradeModal && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-6 bg-black/40 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white p-8 rounded-[2.5rem] shadow-2xl border-2 border-[#F0FAF6] max-w-sm w-full text-center animate-in zoom-in-95">
            <button onClick={() => setShowUpgradeModal(false)} className="absolute top-5 right-5 text-gray-400 hover:text-gray-600 transition-colors"><X size={20} /></button>
          <div className={`w-20 h-20 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-sm ${isTrialExpired ? 'bg-alert/10 text-alert' : 'bg-[#F0FAF6] text-fresco'}`}>
  {isTrialExpired ? <AlertTriangle size={40} /> : <Zap size={40} fill="currentColor" />}
</div>
            <h2 className="text-2xl font-black mb-3 uppercase italic text-gray-900 leading-none tracking-tighter">Sección Pro</h2>
            <p className="text-gray-500 text-sm leading-relaxed mb-8 font-medium">{upgradeMsg}</p>
            <div className="space-y-3">
              <Link href="/dashboard/plan" onClick={() => setShowUpgradeModal(false)} className="block w-full py-4 bg-black text-white rounded-2xl font-black uppercase text-xs tracking-widest">ACTIVAR UN PLAN 🚀</Link>
              <button onClick={() => setShowUpgradeModal(false)} className="block w-full py-3 text-gray-400 font-bold uppercase text-[10px]">Más tarde</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Rentabilidad bloqueada por plan */}
      {showRentabilidadModal && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-6 bg-black/40 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white p-8 rounded-[2.5rem] shadow-2xl border-2 border-[#F0FAF6] max-w-sm w-full text-center animate-in zoom-in-95 relative">
            <button onClick={() => setShowRentabilidadModal(false)} className="absolute top-5 right-5 text-gray-400 hover:text-gray-600 transition-colors"><X size={20} /></button>
            <div className="w-20 h-20 bg-[#F0FAF6] text-fresco rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-sm">
              <TrendingUp size={40} />
            </div>
            <h2 className="text-2xl font-black mb-3 uppercase italic text-gray-900 leading-none tracking-tighter">Disponible en el Plan PLUS</h2>
            <p className="text-gray-500 text-sm leading-relaxed mb-8 font-medium">
              Rentabilidad es exclusiva del Plan PLUS. 💎
            </p>
            <div className="space-y-3">
              <Link href="/dashboard/plan" onClick={() => setShowRentabilidadModal(false)} className="block w-full py-4 bg-black text-white rounded-2xl font-black uppercase text-xs tracking-widest">VER PLAN PLUS 🚀</Link>
              <button onClick={() => setShowRentabilidadModal(false)} className="block w-full py-3 text-gray-400 font-bold uppercase text-[10px]">Más tarde</button>
            </div>
          </div>
        </div>
      )}

      {/* qz-tray.js disponible en todo el dashboard — onLoad dispara 'qz-ready' */}
      <Script
        src="/qz-tray.js"
        strategy="afterInteractive"
        onLoad={() => window.dispatchEvent(new Event('qz-ready'))}
      />
    </div>
  );
}