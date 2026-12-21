import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

// Logo oficial de Snappy (archivos de /public). No se redibuja.
export function SnappyMark({ className = "" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo-snappy.svg" alt="" aria-hidden="true" width={23} height={32} className={cn("h-9 w-auto", className)} />;
}

export function SnappyLogo({ compact = false }: { compact?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo-snappy-completo.svg"
      alt="Snappy"
      width={129}
      height={45}
      className={compact ? "h-9 w-auto" : "h-[45px] w-auto"}
    />
  );
}

type SectionHeadingProps = {
  eyebrow: string;
  title: ReactNode;
  description?: string;
  align?: "left" | "center";
  inverted?: boolean;
};

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "center",
  inverted = false,
}: SectionHeadingProps) {
  return (
    <div className={cn("max-w-3xl", align === "center" && "mx-auto text-center")}>
      <p
        className={cn(
          "mb-4 text-xs font-bold uppercase tracking-[0.2em]",
          inverted ? "text-brand" : "text-primary",
        )}
      >
        {eyebrow}
      </p>
      <h2
        className={cn(
          "text-balance font-display text-3xl font-bold leading-[1.12] tracking-[-0.045em] sm:text-4xl lg:text-5xl",
          inverted ? "text-background" : "text-foreground",
        )}
      >
        {title}
      </h2>
      {description ? (
        <p
          className={cn(
            "mt-5 text-base leading-7 sm:text-lg",
            inverted ? "text-background/70" : "text-muted-foreground",
          )}
        >
          {description}
        </p>
      ) : null}
    </div>
  );
}
