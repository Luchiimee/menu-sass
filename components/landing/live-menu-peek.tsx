"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

const MENU_WIDTH = 390; // el menú se dibuja a este ancho y se achica con transform, como en un celular real

// El menú es del mismo dominio: se le oculta la barra de scroll (se puede seguir scrolleando).
function hideScrollbar(frame: HTMLIFrameElement) {
  try {
    const doc = frame.contentDocument;
    if (!doc) return;
    const style = doc.createElement("style");
    style.textContent = "html,body,*{scrollbar-width:none!important}::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}";
    doc.head.appendChild(style);
  } catch {
    // otro origen: no se puede tocar, queda la barra
  }
}

// Vista de un menú REAL, sin marco de teléfono, flotando sobre la sección. En compu se puede scrollear; en celular un toque abre el menú.
export function LiveMenuPeek({ slug, name, width, height, className }: { slug: string; name: string; width: number; height: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const scale = width / MENU_WIDTH;
  const href = `/${slug}`;

  useEffect(() => {
    if (show || !ref.current) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShow(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [show]);

  return (
    <div
      ref={ref}
      className={cn("relative overflow-hidden bg-card shadow-lp-card ring-1 ring-foreground/5", className)}
      style={{ width, height }}
    >
      {!loaded ? <div className="dot-grid absolute inset-0 animate-pulse bg-mint/60" /> : null}
      {show ? (
        <iframe
          src={href}
          title={`Menú de ${name}`}
          loading="lazy"
          onLoad={(e) => {
            hideScrollbar(e.currentTarget);
            setLoaded(true);
          }}
          className={cn(
            "pointer-events-none absolute left-0 top-0 origin-top-left border-0 bg-card transition-opacity duration-500 md:pointer-events-auto",
            loaded ? "opacity-100" : "opacity-0",
          )}
          style={{ width: MENU_WIDTH, height: height / scale, transform: `scale(${scale})` }}
        />
      ) : null}
      <a href={href} target="_blank" rel="noreferrer" aria-label={`Abrir el menú de ${name}`} className="absolute inset-0 z-10 md:hidden" />
    </div>
  );
}
