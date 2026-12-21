"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";

import { LinkButton } from "@/components/landing/button";
import { cn } from "@/lib/cn";

// Botón flotante de WhatsApp. Se esconde mientras se ven los precios o el cierre, para no tapar sus botones.
export function FloatingWhatsApp({ href }: { href: string }) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const targets = ["precios", "cierre"].map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    if (!targets.length || typeof IntersectionObserver === "undefined") return;
    const visible = new Set<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
        setHidden(visible.size > 0);
      },
      { rootMargin: "0px 0px -15% 0px" },
    );
    targets.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, []);

  return (
    <LinkButton
      size="lg"
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label="Consultar por WhatsApp"
      className={cn(
        "fixed bottom-5 right-5 z-40 hidden shadow-lp-float transition-all duration-300 md:inline-flex",
        hidden && "pointer-events-none translate-y-4 opacity-0",
      )}
    >
      <MessageCircle /> ¿Hablamos?
    </LinkButton>
  );
}
