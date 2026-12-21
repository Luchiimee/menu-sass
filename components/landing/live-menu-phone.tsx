"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";

import { cn } from "@/lib/cn";

// Teléfono con un menú REAL de Snappy adentro (iframe a /<slug>, mismo dominio): se ve la plantilla de verdad.
// - El menú se dibuja a 390px de ancho y se achica con transform, como en un celular real.
// - interactive: en compu se puede scrollear y tocar el menú; en celular un toque abre el menú completo
//   (así el iframe no se "traga" el scroll de la página).
// - El iframe se carga recién cuando el teléfono está cerca de la pantalla (salvo eager).

const MENU_WIDTH = 390;

type Props = {
  slug: string;
  name: string;
  width: number; // ancho de la pantalla del teléfono, en px
  height: number; // alto de la pantalla, en px
  interactive?: boolean;
  eager?: boolean;
  className?: string;
};

export function LiveMenuPhone({ slug, name, width, height, interactive = false, eager = false, className }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(eager);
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
      className={cn("relative shrink-0 rounded-[2.4rem] border-[8px] border-foreground bg-foreground shadow-lp-card", className)}
      style={{ width: width + 16, height: height + 16 }}
    >
      <div className="absolute left-1/2 top-1 z-20 h-4 w-16 -translate-x-1/2 rounded-full bg-foreground" />
      <div className="relative h-full w-full overflow-hidden rounded-[1.9rem] bg-card">
        {!loaded ? <div className="dot-grid absolute inset-0 animate-pulse bg-mint/60" /> : null}
        {show ? (
          <iframe
            src={href}
            title={`Menú de ${name}`}
            loading={eager ? "eager" : "lazy"}
            onLoad={() => setLoaded(true)}
            tabIndex={interactive ? 0 : -1}
            aria-hidden={interactive ? undefined : true}
            className={cn(
              "absolute left-0 top-0 origin-top-left border-0 bg-card transition-opacity duration-500",
              loaded ? "opacity-100" : "opacity-0",
              interactive ? "pointer-events-none md:pointer-events-auto" : "pointer-events-none",
            )}
            style={{ width: MENU_WIDTH, height: height / scale, transform: `scale(${scale})` }}
          />
        ) : null}
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          aria-label={`Abrir el menú de ${name}`}
          className={cn("absolute inset-0 z-10", interactive && "md:hidden")}
        />
      </div>
      {interactive ? (
        <span className="pointer-events-none absolute -bottom-3 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-card px-3 py-1 text-[11px] font-bold text-foreground shadow-lp-float md:inline-flex">
          Probalo acá <ArrowUpRight className="size-3" />
        </span>
      ) : null}
    </div>
  );
}

// Muestra a los hijos solo en pantallas de al menos `minWidth` px (para no cargar iframes que no se ven en celular).
export function MinWidth({ minWidth, children }: { minWidth: number; children: React.ReactNode }) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${minWidth}px)`);
    const update = () => setOk(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [minWidth]);
  return ok ? <>{children}</> : null;
}
