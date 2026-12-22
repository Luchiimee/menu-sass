"use client";

import { useState } from "react";
import { MessageSquareQuote, Sparkles } from "lucide-react";

import { cn } from "@/lib/cn";

// Burbuja de reseña al costado de un menú de ejemplo. Va DESPUÉS del menú en el DOM (peer/menu):
// solo se corre cuando el mouse está sobre el menú; si el mouse está sobre la burbuja, se queda
// (así se puede tocar "Ver más").
export function ReviewBubble({ text, author }: { text: string; author?: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 110;

  return (
    <figure
      className={cn(
        "absolute -right-20 top-16 z-20 hidden w-60 rounded-2xl rounded-bl-md bg-card p-4 text-left shadow-lp-float ring-1 ring-foreground/5 transition-all duration-500 ease-out md:block",
        "md:peer-hover/menu:pointer-events-none md:peer-hover/menu:-translate-y-40 md:peer-hover/menu:translate-x-12 md:peer-hover/menu:rotate-3 md:peer-hover/menu:opacity-10",
      )}
    >
      {author ? (
        <MessageSquareQuote className="mb-2 size-5 text-primary" />
      ) : (
        <Sparkles className="mb-2 size-4 text-primary" />
      )}
      <blockquote className={cn("text-sm leading-6 text-foreground/80", !open && long && "line-clamp-3")}>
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
