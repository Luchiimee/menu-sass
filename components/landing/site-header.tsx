"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";

import { SnappyLogo } from "@/components/landing/brand";
import { LinkButton, buttonClass } from "@/components/landing/button";

const navigation = [
  { label: "Cómo funciona", href: "#como-funciona" },
  { label: "Ejemplos", href: "#ejemplos" },
  { label: "Funcionalidades", href: "#funcionalidades" },
  { label: "Precios", href: "#precios" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8 lg:px-10">
        <a href="#inicio" aria-label="Snappy, ir al inicio" className="shrink-0 rounded-full">
          <SnappyLogo />
        </a>

        <nav aria-label="Navegación principal" className="hidden items-center gap-7 lg:flex">
          {navigation.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-full text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <LinkButton variant="ghost" size="sm" href="/login">
            Iniciar sesión
          </LinkButton>
          <LinkButton href="/register">
            Probar gratis <ArrowRight />
          </LinkButton>
        </div>

        <button
          type="button"
          className={buttonClass("ghost", "icon", "md:hidden")}
          aria-label="Abrir menú"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <Menu className="size-5" />
        </button>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <button
            type="button"
            aria-label="Cerrar menú"
            className="absolute inset-0 bg-foreground/40"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-y-0 right-0 flex w-[88%] max-w-sm flex-col bg-background shadow-lp-card">
            <div className="flex items-start justify-between border-b border-border p-6">
              <div>
                <SnappyLogo compact />
                <p className="mt-2 text-sm text-muted-foreground">Todo tu negocio, en un solo lugar.</p>
              </div>
              <button
                type="button"
                className={buttonClass("ghost", "icon", "-mr-2 -mt-1")}
                aria-label="Cerrar menú"
                onClick={() => setOpen(false)}
              >
                <X className="size-5" />
              </button>
            </div>
            <nav aria-label="Navegación móvil" className="grid gap-1 p-4">
              {navigation.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="rounded-2xl px-4 py-3 font-display text-lg font-semibold transition-colors hover:bg-secondary"
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="mt-auto grid gap-3 border-t border-border p-6">
              <LinkButton size="lg" href="/register">
                Probar 14 días gratis <ArrowRight />
              </LinkButton>
              <LinkButton variant="outline" size="lg" href="/login">
                Iniciar sesión
              </LinkButton>
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
