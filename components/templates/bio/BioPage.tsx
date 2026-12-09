// Página de SnappyLinks (logo, título, descripción, botones y redes) en el diseño elegido (lib/bioTemplates).
// La usan la vista previa del panel, las miniaturas para elegir diseño y la página pública: se ve igual en los tres.

import type { CSSProperties, ReactNode } from 'react';
import { ExternalLink, Instagram, Facebook, Globe, MessageCircle, Music2, ArrowUpRight, Zap } from 'lucide-react';
import { bioTemplateById, withMenuLinkSynced } from '@/lib/bioTemplates';

const alpha = (hex: string | undefined | null, a: number) => {
  const h = String(hex || '#000000').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return `rgba(0,0,0,${a})`;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

export function formatBioLink(url: string, type?: string) {
  if (!url) return '#';
  const clean = url.trim();
  if (type === 'whatsapp' || (clean.length < 15 && !clean.includes('.'))) return `https://wa.me/${clean.replace(/\D/g, '')}`;
  if (clean.startsWith('http://') || clean.startsWith('https://')) return clean;
  return `https://${clean}`;
}

// Fondo de la página (color o imagen). El que llama lo pone en su contenedor.
export function bioBackgroundStyle(data: any): CSSProperties {
  const t = bioTemplateById(data?.snappylink_template_id);
  const bg = data?.snappylink_bg_color || t.palette.bg;
  const base: CSSProperties = {
    backgroundColor: bg,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
  if (data?.snappylink_bg_img) {
    // Capa de color sobre la foto para que se lea el texto (oscura o clara, con la opacidad que elige el dueño)
    const raw = Number(data?.snappylink_bg_overlay);
    const op = Number.isFinite(raw) && data?.snappylink_bg_overlay !== null && data?.snappylink_bg_overlay !== undefined ? Math.min(0.9, Math.max(0, raw)) : 0.2;
    const tint = data?.snappylink_bg_overlay_color === 'light' ? '#ffffff' : '#000000';
    return { ...base, backgroundImage: `linear-gradient(${alpha(tint, op)}, ${alpha(tint, op)}), url(${data.snappylink_bg_img})` };
  }
  if (t.id === 'bio-gradient') return { ...base, backgroundImage: `linear-gradient(160deg, ${bg} 0%, ${data?.snappylink_shadow_color || t.palette.shadow} 100%)` };
  // Glass sin foto: un degradé suave sobre el color, para que el vidrio se note
  if (t.id === 'bio-glass') return { ...base, backgroundImage: `radial-gradient(circle at 20% 10%, ${alpha('#ffffff', 0.25)}, transparent 45%), radial-gradient(circle at 85% 80%, ${alpha(data?.snappylink_shadow_color || t.palette.shadow, 0.45)}, transparent 50%)` };
  return base;
}

type Colors = { title: string; desc: string; btn: string; btnText: string; shadow: string };

function buttonStyle(id: string, c: Colors): { className: string; style: CSSProperties; arrow: boolean; align: 'center' | 'left' } {
  switch (id) {
    case 'bio-solid':
      return { className: 'rounded-2xl py-4', style: { backgroundColor: c.btn, color: c.btnText, boxShadow: `0 8px 20px ${alpha(c.shadow, 0.25)}` }, arrow: false, align: 'center' };
    case 'bio-glass':
      return { className: 'rounded-2xl py-4 backdrop-blur-md', style: { backgroundColor: alpha(c.btn, 0.14), color: c.btnText, border: `1px solid ${alpha(c.btn, 0.35)}` }, arrow: true, align: 'center' };
    case 'bio-dark':
      return { className: 'rounded-xl py-4', style: { backgroundColor: c.btn, color: c.btnText, border: `1px solid ${alpha(c.shadow, 0.6)}` }, arrow: true, align: 'left' };
    case 'bio-minimal':
      return { className: 'rounded-none py-4 px-1', style: { color: c.btnText, borderBottom: `1px solid ${c.btn}` }, arrow: true, align: 'left' };
    case 'bio-retro':
      return { className: 'rounded-none py-4', style: { backgroundColor: c.btn, color: c.btnText, border: `3px solid ${c.shadow}`, boxShadow: `6px 6px 0 ${c.shadow}` }, arrow: false, align: 'center' };
    case 'bio-elegant':
      return { className: 'rounded-none py-4', style: { color: c.btnText, border: `1px solid ${c.btn}`, backgroundColor: 'transparent' }, arrow: false, align: 'center' };
    case 'bio-neon':
      return { className: 'rounded-full py-3.5', style: { color: c.btnText, border: `2px solid ${c.btn}`, boxShadow: `0 0 14px ${alpha(c.shadow, 0.7)}, inset 0 0 10px ${alpha(c.shadow, 0.25)}` }, arrow: false, align: 'center' };
    case 'bio-card':
      return { className: 'rounded-xl py-3.5', style: { backgroundColor: c.btn, color: c.btnText }, arrow: true, align: 'left' };
    case 'bio-gradient':
      return { className: 'rounded-full py-4', style: { backgroundColor: c.btn, color: c.btnText, boxShadow: '0 10px 25px rgba(0,0,0,0.18)' }, arrow: false, align: 'center' };
    case 'bio-editorial':
      return { className: 'rounded-none py-5 px-0', style: { color: c.btnText, borderTop: `2px solid ${c.btn}` }, arrow: true, align: 'left' };
    case 'bio-soft':
      return { className: 'rounded-full py-4', style: { backgroundColor: c.btn, color: c.btnText, boxShadow: `0 4px 0 ${c.shadow}` }, arrow: false, align: 'center' };
    default: // bio-modern
      return { className: 'rounded-full py-3.5 border-2 bg-white', style: { borderColor: c.btn, color: c.btnText, boxShadow: `4px 4px 0 ${c.shadow}` }, arrow: false, align: 'center' };
  }
}

function labelClass(id: string) {
  switch (id) {
    case 'bio-elegant': return 'text-[11px] uppercase tracking-[0.3em] font-medium';
    case 'bio-editorial': return 'text-xl font-black tracking-tight';
    case 'bio-card': return 'text-sm font-bold';
    case 'bio-gradient': return 'text-sm font-black';
    case 'bio-minimal': return 'text-sm font-semibold';
    case 'bio-dark': return 'text-sm font-bold';
    case 'bio-solid':
    case 'bio-soft': return 'text-sm font-black';
    default: return 'text-[11px] font-black uppercase tracking-tight';
  }
}

function titleClass(id: string) {
  switch (id) {
    case 'bio-elegant': return 'text-3xl font-normal tracking-wide';
    case 'bio-minimal': return 'text-2xl font-bold tracking-tight';
    case 'bio-soft': return 'text-2xl font-black';
    case 'bio-neon': return 'text-2xl font-black uppercase tracking-widest';
    case 'bio-retro': return 'text-3xl font-black uppercase';
    case 'bio-editorial': return 'text-5xl font-black tracking-tighter leading-[0.9]';
    case 'bio-card': return 'text-xl font-black';
    case 'bio-gradient': return 'text-3xl font-black tracking-tight';
    default: return 'text-2xl font-black uppercase italic tracking-tighter leading-none';
  }
}

const socialIcon = (type: string, size = 22) => {
  switch (type) {
    case 'instagram': return <Instagram size={size} strokeWidth={1.6} />;
    case 'tiktok': return <Music2 size={size} strokeWidth={1.6} />;
    case 'facebook': return <Facebook size={size} strokeWidth={1.6} />;
    case 'whatsapp': return <MessageCircle size={size} strokeWidth={1.6} />;
    case 'web': return <Globe size={size} strokeWidth={1.6} />;
    default: return <ExternalLink size={size} strokeWidth={1.6} />;
  }
};

export default function BioPage({
  data,
  links,
  logoSrc,
  placeholderBio,
  footer = true,
}: {
  data: any;
  links: any[];             // ya recortados según el plan
  logoSrc: string;
  placeholderBio?: string;  // texto cuando no hay descripción (solo en la vista previa)
  footer?: boolean;
}) {
  const t = bioTemplateById(data?.snappylink_template_id);
  const p = t.palette;
  const c: Colors = {
    title: data?.snappylink_title_color || p.title,
    desc: data?.snappylink_desc_color || p.desc,
    btn: data?.snappylink_btn_color || p.btn,
    btnText: data?.snappylink_btn_text_color || p.btnText,
    shadow: data?.snappylink_shadow_color || p.shadow,
  };
  const serif = t.id === 'bio-elegant' ? { fontFamily: 'Georgia, "Times New Roman", serif' } : undefined;
  const socialColor = t.id === 'bio-modern' ? c.btn : t.id === 'bio-neon' ? c.btnText : c.title;
  const synced = withMenuLinkSynced(links, data?.slug);

  const avatarClass = t.id === 'bio-minimal' || t.id === 'bio-retro' || t.id === 'bio-card' ? 'rounded-2xl' : t.id === 'bio-editorial' ? 'rounded-none' : 'rounded-full';
  const left = t.id === 'bio-editorial';
  const avatarStyle: CSSProperties =
    t.id === 'bio-modern' ? { border: `4px solid ${c.btn}` }
    : t.id === 'bio-retro' ? { border: `3px solid ${c.shadow}`, boxShadow: `5px 5px 0 ${c.shadow}` }
    : t.id === 'bio-neon' ? { border: `2px solid ${c.btn}`, boxShadow: `0 0 18px ${alpha(c.shadow, 0.7)}` }
    : t.id === 'bio-elegant' ? { border: `1px solid ${c.btn}`, padding: 4 }
    : t.id === 'bio-glass' ? { border: `2px solid ${alpha('#ffffff', 0.5)}` }
    : t.id === 'bio-gradient' ? { border: `4px solid ${alpha('#ffffff', 0.85)}`, boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }
    : t.id === 'bio-editorial' ? { }
    : { boxShadow: '0 10px 25px rgba(0,0,0,0.12)' };

  const socials: { key: string; href: string; icon: ReactNode }[] = [];
  if (data?.instagram) socials.push({ key: 'ig', href: formatBioLink(data.instagram), icon: socialIcon('instagram') });
  if (data?.tiktok) socials.push({ key: 'tt', href: formatBioLink(data.tiktok), icon: socialIcon('tiktok') });
  if (data?.facebook) socials.push({ key: 'fb', href: formatBioLink(data.facebook), icon: socialIcon('facebook') });
  if (data?.phone) socials.push({ key: 'wa', href: formatBioLink(data.phone, 'whatsapp'), icon: socialIcon('whatsapp') });
  (data?.snappylink_social_links || []).forEach((s: any, i: number) => {
    if (s?.url) socials.push({ key: `x${i}`, href: formatBioLink(s.url, s.type), icon: socialIcon(s.type) });
  });
  const Socials = () => socials.length ? (
    <div className="flex flex-wrap justify-center gap-6 py-6 w-full">
      {socials.map((s) => (
        <a key={s.key} href={s.href} target="_blank" rel="noopener noreferrer" className="transition-transform hover:scale-110" style={{ color: socialColor }}>{s.icon}</a>
      ))}
    </div>
  ) : null;

  const pos = data?.snappylink_social_pos || 'bottom';
  const bio = data?.snappylink_bio || placeholderBio || '';

  const content = (
    <>
      <div className={`${left ? 'w-16 h-16 self-start' : 'w-24 h-24'} overflow-hidden mb-6 shrink-0 ${avatarClass}`} style={avatarStyle}>
        <img src={logoSrc} className={`w-full h-full object-cover ${avatarClass}`} alt="logo" />
      </div>

      <div className={`${left ? 'text-left self-stretch' : 'text-center px-2'} space-y-2 mb-8`}>
        <h1 className={titleClass(t.id)} style={{ color: c.title, ...serif }}>{data?.snappylink_title || data?.name}</h1>
        {t.id === 'bio-elegant' && <div className="mx-auto w-10 h-px" style={{ backgroundColor: c.btn }} />}
        {bio && <p className={`text-xs font-medium max-w-xs leading-relaxed ${left ? '' : 'mx-auto'}`} style={{ color: c.desc }}>{bio}</p>}
      </div>

      {pos === 'top' && <Socials />}

      <div className={`w-full ${t.id === 'bio-minimal' || t.id === 'bio-editorial' ? 'space-y-0' : t.id === 'bio-card' ? 'space-y-2.5' : 'space-y-4'}`}>
        {synced.map((link: any, i: number) => {
          const b = buttonStyle(t.id, c);
          return (
            <a
              key={i}
              href={formatBioLink(link.url)}
              target="_blank"
              rel="noopener noreferrer"
              className={`group w-full px-5 flex items-center gap-3 transition-transform active:scale-[0.98] hover:-translate-y-0.5 ${b.className}`}
              style={{ ...b.style, ...serif }}
            >
              {t.id === 'bio-editorial' && <span className="text-xs font-black w-7 shrink-0" style={{ color: c.shadow }}>{String(i + 1).padStart(2, '0')}</span>}
              <span className={`flex-1 ${b.align === 'center' ? 'text-center' : 'text-left'} ${labelClass(t.id)}`}>{link.label}</span>
              {b.arrow && <ArrowUpRight size={16} className="opacity-60 group-hover:opacity-100 shrink-0" />}
            </a>
          );
        })}
      </div>

      {pos !== 'top' && <Socials />}
    </>
  );

  return (
    <div className="w-full flex flex-col items-center">
      {t.id === 'bio-card' ? (
        // Tarjeta: todo adentro de una tarjeta sobre el fondo
        <div className="w-full flex flex-col items-center rounded-[2rem] px-6 pt-8 pb-4" style={{ backgroundColor: c.shadow, boxShadow: '0 20px 50px rgba(15,23,42,0.12)' }}>
          {content}
        </div>
      ) : content}

      {footer && (
        <a href="https://snappy.uno" target="_blank" rel="noopener noreferrer" className="mt-8 py-6 no-underline opacity-40 hover:opacity-100 transition-opacity">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] flex items-center gap-2" style={{ color: c.desc }}>
            Potenciado por <Zap size={12} className="fill-yellow-400 text-yellow-400" /> Snappy
          </p>
        </a>
      )}
    </div>
  );
}
