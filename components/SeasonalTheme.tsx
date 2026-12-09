'use client';

// Temática por fecha (lib/season): una animación corta al entrar (nieve, confeti, murciélagos) que después se va, y
// adornos chicos que quedan en las esquinas de arriba. Nunca intercepta toques (pointer-events: none) y no tapa el
// carrito ni los botones de pedir (todo va arriba). Sin librerías.
//   contained: dentro de un contenedor (vista previa del panel) en vez de toda la pantalla.
//   replayKey: al cambiar, vuelve a mostrar la animación (botón "Ver animación" del panel).
// La animación se muestra una vez por visita (sessionStorage) y nunca si el celular pide "reducir movimiento".

import { useEffect, useMemo, useState } from 'react';
import type { SeasonTheme } from '@/lib/season';

const DURATION_MS = 5200;

function rand(seed: number) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export default function SeasonalTheme({ theme, contained = false, replayKey = 0, alwaysPlay = false }: {
  theme: SeasonTheme;
  contained?: boolean;
  replayKey?: number;
  alwaysPlay?: boolean;
}) {
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* sin matchMedia */ }
    if (reduce) return;
    const key = `snappy_season_${theme}`;
    if (!alwaysPlay) {
      try { if (sessionStorage.getItem(key) === '1') return; sessionStorage.setItem(key, '1'); } catch { /* sin storage */ }
    }
    setPlaying(true);
    const t = setTimeout(() => setPlaying(false), DURATION_MS);
    return () => clearTimeout(t);
  }, [theme, replayKey, alwaysPlay]);

  const particles = useMemo(() => {
    const n = theme === 'halloween' ? 9 : 42;
    return Array.from({ length: n }, (_, i) => ({
      left: rand(i + 1) * 100,
      delay: rand(i + 50) * (theme === 'halloween' ? 2.2 : 2.6),
      dur: 2.6 + rand(i + 99) * 2.2,
      size: theme === 'navidad' ? 4 + rand(i + 7) * 8 : theme === 'anionuevo' ? 6 + rand(i + 7) * 6 : 22 + rand(i + 7) * 16,
      hue: Math.floor(rand(i + 3) * 6),
      top: 10 + rand(i + 21) * 60,
      sway: (rand(i + 13) - 0.5) * 60,
    }));
  }, [theme]);

  const pos = contained ? 'absolute' : 'fixed';
  const confetti = ['#F43F5E', '#F59E0B', '#10B981', '#3B82F6', '#A855F7', '#FDE047'];

  return (
    // En la vista previa del panel arranca debajo de la barra de estado del celular dibujado
    <div aria-hidden="true" className={`${pos} inset-x-0 bottom-0 pointer-events-none overflow-hidden`} style={{ zIndex: 45, top: contained ? 30 : 0 }}>
      <style>{`
        @keyframes snappy-fall { 0% { transform: translate3d(0,-10vh,0) rotate(0deg); opacity: 0 } 10% { opacity: 1 } 100% { transform: translate3d(var(--sway),110vh,0) rotate(360deg); opacity: .9 } }
        @keyframes snappy-fall-c { 0% { top: -5%; transform: translateX(0) rotate(0deg); opacity: 0 } 10% { opacity: 1 } 100% { top: 105%; transform: translateX(var(--sway)) rotate(540deg); opacity: .9 } }
        @keyframes snappy-bat { 0% { left: -15%; transform: translateY(0) scaleY(1) } 25% { transform: translateY(-30px) scaleY(.6) } 50% { transform: translateY(20px) scaleY(1) } 75% { transform: translateY(-20px) scaleY(.6) } 100% { left: 115%; transform: translateY(0) scaleY(1) } }
        @keyframes snappy-fadeout { 0%, 80% { opacity: 1 } 100% { opacity: 0 } }
        @keyframes snappy-twinkle { 0%, 100% { opacity: .35; transform: scale(.85) } 50% { opacity: 1; transform: scale(1.1) } }
        @keyframes snappy-swing { 0%, 100% { transform: rotate(-6deg) } 50% { transform: rotate(6deg) } }
        @keyframes snappy-spider { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(6px) } }
      `}</style>

      {/* 1) Animación de entrada */}
      {playing && (
        <div className="absolute inset-0" style={{ animation: `snappy-fadeout ${DURATION_MS}ms linear forwards` }}>
          {theme === 'halloween'
            ? particles.map((p, i) => (
                <span key={i} className="absolute" style={{ top: `${p.top}%`, left: '-15%', fontSize: p.size, animation: `snappy-bat ${p.dur + 1}s ease-in-out ${p.delay}s both`, filter: 'drop-shadow(0 2px 2px rgba(0,0,0,.3))' }}>🦇</span>
              ))
            : particles.map((p, i) => (
                <span
                  key={i}
                  className="absolute top-0"
                  style={{
                    left: `${p.left}%`,
                    width: p.size,
                    height: theme === 'anionuevo' ? p.size * 0.45 : p.size,
                    borderRadius: theme === 'navidad' ? '9999px' : 2,
                    backgroundColor: theme === 'navidad' ? '#ffffff' : confetti[p.hue],
                    boxShadow: theme === 'navidad' ? '0 0 4px rgba(255,255,255,.9), 0 0 1px rgba(0,0,0,.25)' : undefined,
                    ['--sway' as any]: `${p.sway}px`,
                    animation: `${contained ? 'snappy-fall-c' : 'snappy-fall'} ${p.dur}s linear ${p.delay}s both`,
                  }}
                />
              ))}
        </div>
      )}

      {/* 2) Adornos que quedan: una franja finita arriba de todo (no tapa botones ni textos) */}
      {theme === 'navidad' && (
        <svg className="absolute top-0 left-0 w-full" height="22" preserveAspectRatio="none" viewBox="0 0 400 22">
          <path d="M0 4 Q 25 14 50 4 T 100 4 T 150 4 T 200 4 T 250 4 T 300 4 T 350 4 T 400 4" stroke="#166534" strokeWidth="1.5" fill="none" />
          {Array.from({ length: 16 }, (_, i) => {
            const x = 12 + i * 25;
            const colors = ['#DC2626', '#F59E0B', '#16A34A', '#2563EB'];
            return (
              <g key={i} style={{ animation: `snappy-twinkle ${1.8 + (i % 3) * 0.5}s ease-in-out ${(i % 4) * 0.3}s infinite`, transformOrigin: `${x}px 12px` }}>
                <rect x={x - 1.5} y={7} width="3" height="3" fill="#78716C" />
                <ellipse cx={x} cy={14} rx="3.2" ry="4.4" fill={colors[i % 4]} />
              </g>
            );
          })}
        </svg>
      )}

      {theme === 'anionuevo' && (
        <div className="absolute top-0 left-0 w-full h-6">
          {Array.from({ length: 14 }, (_, i) => (
            <svg key={i} className="absolute" style={{ left: `${4 + i * 7}%`, top: 2 + (i % 3) * 5, animation: `snappy-twinkle ${2 + (i % 3) * 0.5}s ease-in-out ${(i % 5) * 0.35}s infinite` }} width={6 + (i % 3) * 3} height={6 + (i % 3) * 3} viewBox="0 0 24 24">
              <path d="M12 0l2.6 9.4L24 12l-9.4 2.6L12 24l-2.6-9.4L0 12l9.4-2.6z" fill={i % 2 ? '#F59E0B' : '#FCD34D'} stroke="rgba(0,0,0,.25)" strokeWidth="0.6" />
            </svg>
          ))}
        </div>
      )}

      {theme === 'halloween' && (
        <>
          <svg className="absolute top-0 left-0" width="46" height="46" viewBox="0 0 78 78" style={{ opacity: 0.55 }}>
            <g stroke="#9CA3AF" strokeWidth="1.4" fill="none">
              <line x1="0" y1="0" x2="70" y2="38" /><line x1="0" y1="0" x2="38" y2="70" /><line x1="0" y1="0" x2="58" y2="58" />
              <path d="M20 0 Q 18 8 18 10 Q 12 12 9 18 Q 4 18 0 20" />
              <path d="M40 0 Q 36 14 35 20 Q 26 24 20 34 Q 12 36 0 40" />
              <path d="M60 0 Q 56 20 53 29 Q 40 36 30 52 Q 16 56 0 60" />
            </g>
          </svg>
          <div className="absolute top-0" style={{ right: '30%', animation: 'snappy-spider 3.4s ease-in-out infinite' }}>
            <div className="mx-auto w-px h-3 bg-gray-400/80" />
            <svg width="16" height="13" viewBox="0 0 22 18" className="-mt-0.5">
              <g stroke="#111827" strokeWidth="1.3" fill="none"><path d="M6 8 L1 4 M6 10 L0 10 M6 12 L1 16 M16 8 L21 4 M16 10 L22 10 M16 12 L21 16" /></g>
              <ellipse cx="11" cy="10" rx="5" ry="6" fill="#111827" /><circle cx="9" cy="8" r="1" fill="#F97316" /><circle cx="13" cy="8" r="1" fill="#F97316" />
            </svg>
          </div>
        </>
      )}
    </div>
  );
}
