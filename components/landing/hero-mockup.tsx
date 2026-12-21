import type { ShowcaseMenu } from "@/lib/landingShowcase";

import { LiveMenuPhone, MinWidth } from "@/components/landing/live-menu-phone";

// Portada: teléfonos con menús demo REALES de Snappy (la plantilla de verdad, cargada en vivo).
// En celular se ve solo el del frente, para no cargar menús que no entran en pantalla.
export function HeroMockup({ menus }: { menus: ShowcaseMenu[] }) {
  const [front, ...rest] = menus;
  const [left, right] = rest;

  return (
    <div className="relative mx-auto flex h-[520px] w-full max-w-[590px] items-center justify-center overflow-hidden rounded-[2rem] border border-primary/10 bg-mint/75 shadow-lp-soft sm:h-[560px] sm:rounded-[2.5rem]">
      {left || right ? (
        <MinWidth minWidth={640}>
          {left ? (
            <LiveMenuPhone
              slug={left.slug}
              name={left.name}
              width={176}
              height={370}
              className="absolute left-[3%] top-[16%] -rotate-6 opacity-95"
            />
          ) : null}
          {right ? (
            <LiveMenuPhone
              slug={right.slug}
              name={right.name}
              width={176}
              height={370}
              className="absolute right-[3%] top-[16%] rotate-6 opacity-95"
            />
          ) : null}
        </MinWidth>
      ) : null}
      {front ? (
        <LiveMenuPhone
          slug={front.slug}
          name={front.name}
          width={236}
          height={470}
          eager
          className="lp-float relative z-10"
        />
      ) : null}
    </div>
  );
}
