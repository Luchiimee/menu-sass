// Animaciones de entrada de las temáticas (components/SeasonalTheme.tsx), dibujadas en un <canvas> sin librerías:
// nieve con profundidad y viento, cañones de confeti con fuegos artificiales y murciélagos que aletean. Corren unos
// segundos y se apagan solas (después no queda ningún requestAnimationFrame andando). Pesan unos pocos KB.

import type { SeasonTheme } from '@/lib/season';

export const SEASON_DURATION_S: Record<SeasonTheme, number> = { navidad: 6, anionuevo: 4.8, halloween: 5.5 };

const CONFETTI = ['#F43F5E', '#F59E0B', '#10B981', '#3B82F6', '#A855F7', '#FDE047', '#EC4899'];
const r = (a: number, b: number) => a + Math.random() * (b - a);

type Flake = { x: number; y: number; z: number; ph: number; vy: number };
type Bit = { x: number; y: number; vx: number; vy: number; rot: number; vr: number; flip: number; w: number; h: number; c: string; delay: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; delay: number };
type Bat = { x: number; y0: number; vx: number; amp: number; f: number; ph: number; s: number; delay: number };

function drawFlake(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, rot: number) {
  // Copo de seis puntas, con un borde gris azulado suave para que se vea también sobre menús blancos
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.lineCap = 'round';
  for (const [color, width] of [['rgba(100,130,160,0.55)', 2.6], ['#ffffff', 1.4]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const ex = Math.cos(a) * size, ey = Math.sin(a) * size;
      ctx.moveTo(0, 0);
      ctx.lineTo(ex, ey);
      const bx = Math.cos(a) * size * 0.55, by = Math.sin(a) * size * 0.55;
      for (const s of [-1, 1]) {
        const b = a + s * 0.6;
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(b) * size * 0.35, by + Math.sin(b) * size * 0.35);
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawBat(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, flap: number) {
  // Silueta de murciélago: cuerpo, orejas y alas que suben y bajan con `flap` (-1 a 1)
  const wy = flap * 9 * s;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#1E1B2E';
  ctx.beginPath();
  ctx.moveTo(0, -3 * s);
  ctx.quadraticCurveTo(-8 * s, -6 * s - wy, -20 * s, -2 * s - wy * 1.3);
  ctx.quadraticCurveTo(-15 * s, 1 * s - wy * 0.6, -14 * s, 5 * s - wy * 0.4);
  ctx.quadraticCurveTo(-9 * s, 2 * s, -6 * s, 6 * s);
  ctx.quadraticCurveTo(-3 * s, 3 * s, 0, 6 * s);
  ctx.quadraticCurveTo(3 * s, 3 * s, 6 * s, 6 * s);
  ctx.quadraticCurveTo(9 * s, 2 * s, 14 * s, 5 * s - wy * 0.4);
  ctx.quadraticCurveTo(15 * s, 1 * s - wy * 0.6, 20 * s, -2 * s - wy * 1.3);
  ctx.quadraticCurveTo(8 * s, -6 * s - wy, 0, -3 * s);
  ctx.fill();
  // cabeza y orejas
  ctx.beginPath();
  ctx.ellipse(0, -2 * s, 3 * s, 3.6 * s, 0, 0, Math.PI * 2);
  ctx.moveTo(-2.4 * s, -4 * s); ctx.lineTo(-2.8 * s, -8 * s); ctx.lineTo(-0.6 * s, -5 * s);
  ctx.moveTo(2.4 * s, -4 * s); ctx.lineTo(2.8 * s, -8 * s); ctx.lineTo(0.6 * s, -5 * s);
  ctx.fill();
  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.arc(-1.1 * s, -2.4 * s, 0.6 * s, 0, Math.PI * 2);
  ctx.arc(1.1 * s, -2.4 * s, 0.6 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Arranca la animación en el canvas y devuelve la función para cortarla antes de tiempo.
export function playSeason(canvas: HTMLCanvasElement, theme: SeasonTheme): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let W = 0, H = 0;
  const resize = () => {
    const box = canvas.getBoundingClientRect();
    W = box.width; H = box.height;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const dur = SEASON_DURATION_S[theme];
  const area = Math.max(1, W * H);

  // Nieve: tres profundidades (los de adelante más grandes, rápidos y nítidos); los más grandes son copos dibujados
  const flakes: Flake[] = Array.from({ length: Math.round(Math.min(160, Math.max(70, area / 4500))) }, () => {
    const z = Math.random();
    return { x: r(0, W), y: r(-H * 0.7, -10), z, ph: r(0, Math.PI * 2), vy: 70 + z * 120 };
  });

  // Confeti: dos cañones desde abajo, en dos tandas; y fuegos artificiales arriba
  const bits: Bit[] = [];
  const sparks: Spark[] = [];
  if (theme === 'anionuevo') {
    const n = Math.round(Math.min(90, Math.max(45, W / 6)));
    for (const [side, delay] of [[0, 0], [1, 0], [0, 1.1], [1, 1.1]] as const) {
      for (let i = 0; i < n / 2; i++) {
        const dir = side === 0 ? 1 : -1;
        const speed = r(H * 1.1, H * 1.6);
        const ang = r(-1.35, -0.85);
        bits.push({
          x: side === 0 ? -5 : W + 5, y: H + 5,
          vx: Math.cos(ang) * speed * 0.55 * dir, vy: Math.sin(ang) * speed,
          rot: r(0, Math.PI), vr: r(-8, 8), flip: r(6, 14), w: r(6, 10), h: r(3, 5),
          c: CONFETTI[Math.floor(Math.random() * CONFETTI.length)], delay,
        });
      }
    }
    for (const [fx, fy, delay, color] of [[0.3, 0.22, 0.5, '#FDE047'], [0.72, 0.16, 1.4, '#F472B6'], [0.5, 0.3, 2.3, '#FBBF24']] as const) {
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2 + r(-0.05, 0.05);
        const v = r(90, 190);
        const max = r(1.1, 1.6);
        sparks.push({ x: W * fx, y: H * fy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, c: color, delay });
      }
    }
  }

  // Murciélagos: cruzan de un lado al otro subiendo y bajando, cada uno con su aleteo
  const bats: Bat[] = theme === 'halloween'
    ? Array.from({ length: W < 500 ? 6 : 9 }, (_, i) => {
        const ltr = i % 2 === 0;
        return {
          x: ltr ? -40 : W + 40, y0: r(H * 0.12, H * 0.6), vx: (ltr ? 1 : -1) * r(W * 0.22, W * 0.38),
          amp: r(18, 45), f: r(1.2, 2.2), ph: r(0, Math.PI * 2), s: r(0.9, 1.6), delay: r(0, 2.2),
        };
      })
    : [];

  const start = performance.now();
  let last = start;
  let raf = 0;
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = (now - start) / 1000;
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = t > dur - 1 ? Math.max(0, dur - t) : 1;

    if (theme === 'navidad') {
      const wind = Math.sin(t * 0.6) * 18;
      for (const f of flakes) {
        f.y += f.vy * dt;
        f.x += (Math.sin(t * (0.8 + f.z) + f.ph) * (12 + f.z * 18) + wind * f.z) * dt;
        if (f.y > H + 12) { f.y = -12; f.x = r(0, W); }
        if (f.y < -12) continue;
        const size = 1.5 + f.z * 4.5;
        if (f.z > 0.82) {
          drawFlake(ctx, f.x, f.y, size + 2, t * (0.4 + f.z) + f.ph);
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, size, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255,255,255,${0.55 + f.z * 0.45})`;
          ctx.fill();
          ctx.lineWidth = 0.8;
          ctx.strokeStyle = 'rgba(100,130,160,0.5)';
          ctx.stroke();
        }
      }
    }

    if (theme === 'anionuevo') {
      const g = H * 1.1;
      for (const b of bits) {
        if (t < b.delay) continue;
        b.vy += g * dt;
        b.vx *= 0.985; b.vy *= 0.985;
        if (b.vy > 140) { b.vy = 140; b.vx += Math.sin(t * 3 + b.rot) * 4; }
        b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt;
        if (b.y > H + 20) continue;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.scale(1, Math.cos(t * b.flip));
        ctx.fillStyle = b.c;
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.restore();
      }
      for (const s of sparks) {
        if (t < s.delay || s.life <= 0) continue;
        s.life -= dt;
        s.vy += 60 * dt;
        s.vx *= 0.97; s.vy *= 0.97;
        s.x += s.vx * dt; s.y += s.vy * dt;
        const k = s.life / s.max;
        ctx.globalAlpha = Math.min(ctx.globalAlpha, 1) * k;
        ctx.fillStyle = s.c;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 1.2 + k * 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = t > dur - 1 ? Math.max(0, dur - t) : 1;
      }
    }

    if (theme === 'halloween') {
      for (const b of bats) {
        if (t < b.delay) continue;
        b.x += b.vx * dt;
        const y = b.y0 + Math.sin(t * b.f + b.ph) * b.amp;
        drawBat(ctx, b.x, y, b.s, Math.sin(t * 14 + b.ph));
      }
    }

    if (t < dur) raf = requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, W, H);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
  };
}
