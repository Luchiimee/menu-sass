import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

export function SnappyMark({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 48"
      fill="none"
      aria-hidden="true"
      className={cn("h-9 w-8 text-sun", className)}
    >
      <path
        d="M23.7 1.5 5.8 25.1c-1.1 1.4-.2 3.4 1.6 3.4h9.2l-2.3 17.9c-.3 2.3 2.5 3.4 3.9 1.5l16.3-23.5c1.1-1.6.1-3.8-1.9-3.8h-8.8l3.2-16.6c.4-2.2-1.8-3.7-3.3-2.5Z"
        fill="currentColor"
      />
      <path d="m16.7 28.5 7.1-8.1-3.3 8.1h-3.8Z" fill="var(--color-foreground)" />
    </svg>
  );
}

export function SnappyLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <SnappyMark className={compact ? "h-7 w-6" : ""} />
      <span
        className={cn(
          "font-display font-bold tracking-[-0.055em] text-foreground",
          compact ? "text-xl" : "text-2xl",
        )}
      >
        Snappy
      </span>
    </span>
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
