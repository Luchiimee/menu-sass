"use client";

import { useState } from "react";
import { MessageSquareQuote, Sparkles } from "lucide-react";

import { cn } from "@/lib/cn";

// Burbuja de reseña al costado de un menú de ejemplo. Va DESPUÉS del menú en el DOM (peer/menu):
// solo se corre cuando el mouse está sobre el menú; si el mouse está sobre la burbuja, se queda
// (así se puede tocar "Ver más").
export function ReviewBubble({ text, author, side = "right" }: { text: string; author?: string; side?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 70;

  return (
    <figure
      className={cn(
        "absolute z-20 hidden w-52 rounded-2xl bg-card p-3 text-left shadow-lp-float ring-1 ring-foreground/5 transition-all duration-500 ease-out md:block",
        "md:peer-hover/menu:pointer-events-none md:peer-hover/menu:-translate-y-40 md:peer-hover/menu:opacity-10",
        side === "right"
          ? "-right-[150px] top-24 rounded-bl-md md:peer-hover/menu:translate-x-12 md:peer-hover/menu:rotate-3"
          : "-left-[150px] top-[240px] rounded-br-md md:peer-hover/menu:-translate-x-12 md:peer-hover/menu:-rotate-3",
      )}
    >
      {author ? (
        <MessageSquareQuote className="mb-1.5 size-4 text-primary" />
      ) : (
        <Sparkles className="mb-1.5 size-4 text-primary" />
      )}
      <blockquote className={cn("text-[13px] leading-5 text-foreground/80", !open && long && "line-clamp-2")}>
        {author ? `“${text}”` : text}
      </blockquote>
      {long ? (
        <button type="button" onClick={() => setOpen((v) => !v)} className="mt-1 text-xs font-bold text-primary hover:underline">
          {open ? "Ver menos" : "Ver más"}
        </button>
      ) : null}
      {author ? <figcaption className="mt-2 text-xs font-bold text-foreground">{author}</figcaption> : null}
    </figure>
  );
}
