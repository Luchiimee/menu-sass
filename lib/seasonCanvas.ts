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

// Copa de champagne con la base en (x, y), de alto h, inclinada `tilt` radianes. Líquido dorado con burbujas.
function drawGlass(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, tilt: number, t: number, seed: number) {
  const w = h * 0.38;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  const bowl = new Path2D();
  bowl.moveTo(0, -h * 0.42);
  bowl.bezierCurveTo(-w * 0.62, -h * 0.47, -w * 0.58, -h * 0.82, -w / 2, -h);
  bowl.lineTo(w / 2, -h);
  bowl.bezierCurveTo(w * 0.58, -h * 0.82, w * 0.62, -h * 0.47, 0, -h * 0.42);
  bowl.closePath();
  // vidrio
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fill(bowl);
  // champagne (hasta un poco debajo del borde) con burbujas que suben
  ctx.save();
  ctx.clip(bowl);
  const g = ctx.createLinearGradient(0, -h, 0, -h * 0.42);
  g.addColorStop(0, '#FBE08A');
  g.addColorStop(1, '#E9A93A');
  ctx.fillStyle = g;
  ctx.fillRect(-w, -h * 0.86, w * 2, h * 0.5);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 6; i++) {
    const bx = Math.sin(seed * 7 + i * 2.1) * w * 0.22;
    const by = -h * 0.45 - ((t * 0.35 + i / 6 + seed) % 1) * h * 0.4;
    ctx.beginPath();
    ctx.arc(bx, by, 1.1 + (i % 3) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // contorno, brillo, tallo y base
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(90,90,100,0.75)';
  ctx.stroke(bowl);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, -h * 0.93);
  ctx.quadraticCurveTo(-w * 0.38, -h * 0.72, -w * 0.18, -h * 0.55);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(90,90,100,0.75)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.42);
  ctx.lineTo(0, -h * 0.04);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.025, h * 0.17, h * 0.035, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.stroke();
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
    for (const [fx, fy, delay, color] of [[0.3, 0.22, 0.5, '#FDE047'], [0.72, 0.16, 1.4, '#F472B6'], [0.5, 0.1, 2.3, '#FBBF24']] as const) {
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

    if (theme === 'anionuevo') {
      // Dos copas que entran desde los costados, chocan arriba al centro (con destellos) y se quedan hasta el final
      const gh = Math.max(70, Math.min(110, W * 0.22));
      const cx = W / 2, cy = H * 0.42;
      // Separación de las bases para que se toquen solo los bordes de arriba (copas inclinadas hacia el centro)
      const gap = gh * 0.5;
      const tIn = 1.0;
      const k = Math.min(1, t / tIn);
      const ease = 1 - Math.pow(1 - k, 3);
      const bump = t > tIn ? Math.sin((t - tIn) * 18) * Math.exp(-(t - tIn) * 5) * 0.12 : 0;
      const lx = -gh + (cx - gap + gh) * ease;
      const rx = W + gh - (W + gh - (cx + gap)) * ease;
      drawGlass(ctx, lx, cy, gh, 0.32 - bump, t, 0.13);
      drawGlass(ctx, rx, cy, gh, -0.32 + bump, t, 0.57);
      if (t > tIn && t < tIn + 0.7) {
        const p = (t - tIn) / 0.7;
        const sx = cx, sy = cy - gh * 0.98;
        ctx.save();
        ctx.globalAlpha *= 1 - p;
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          const r1 = 6 + p * 14, r2 = 12 + p * 26;
          ctx.beginPath();
          ctx.moveTo(sx + Math.cos(a) * r1, sy + Math.sin(a) * r1);
          ctx.lineTo(sx + Math.cos(a) * r2, sy + Math.sin(a) * r2);
          ctx.stroke();
        }
        ctx.restore();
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
