import { ArrowUpRight, MessageCircle, Quote } from "lucide-react";

import { SectionHeading } from "@/components/landing/brand";
import { LinkButton } from "@/components/landing/button";
import { LiveMenuPeek } from "@/components/landing/live-menu-peek";
import type { ShowcaseMenu } from "@/lib/landingShowcase";

export function MenuExamples({ menus }: { menus: ShowcaseMenu[] }) {
  if (!menus.length) return null;
  const cols = menus.length >= 3 ? "lg:grid-cols-3" : menus.length === 2 ? "md:grid-cols-2 lg:mx-auto lg:max-w-5xl" : "mx-auto max-w-md";

  return (
    <section id="ejemplos" className="scroll-mt-24 bg-secondary/55 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <SectionHeading
          eyebrow="Ejemplos de menús"
          title={
            <>
              No te lo contamos. <span className="text-primary">Probalo.</span>
            </>
          }
          description="Estos son menús de verdad, cargados en vivo. Recorrelos como lo haría tu cliente: categorías, productos y pedido en pocos toques."
        />

        <div className={`mt-12 grid gap-6 ${cols}`}>
          {menus.map((menu) => {
            const href = `/${menu.slug}`;
            return (
              <article
                key={menu.slug}
                className="group flex flex-col overflow-hidden rounded-[1.75rem] border border-border/80 bg-card shadow-lp-soft"
              >
                <div className="dot-grid relative flex h-72 justify-center overflow-hidden border-b border-border/70 bg-mint/60 px-6 pt-12">
                  <span
                    className={
                      menu.kind === "real"
                        ? "absolute left-4 top-4 z-20 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-sm"
                        : "absolute left-4 top-4 z-20 rounded-full bg-background px-3 py-1.5 text-xs font-bold text-foreground shadow-sm"
                    }
                  >
                    {menu.kind === "real" ? "Cliente real" : "Menú de ejemplo"}
                  </span>
                  <span className="pointer-events-none absolute right-4 top-4 z-20 hidden items-center gap-1 rounded-full bg-background/90 px-3 py-1.5 text-[11px] font-bold text-foreground shadow-sm md:inline-flex">
                    En vivo · probalo acá
                  </span>
                  <LiveMenuPeek slug={menu.slug} name={menu.name} width={260} height={300} className="rotate-[-2deg] transition-transform duration-300 group-hover:rotate-0" />
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <div className="flex items-center gap-3">
                    {menu.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={menu.logo} alt="" loading="lazy" className="size-11 shrink-0 rounded-full border border-border object-cover" />
                    ) : null}
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">{menu.rubro}</p>
                      <h3 className="truncate font-display text-xl font-bold tracking-tight">{menu.name}</h3>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-1 gap-3 rounded-2xl bg-secondary/80 p-4">
                    <Quote className="mt-0.5 size-4 shrink-0 fill-current text-primary" />
                    <p className="text-sm leading-6 text-muted-foreground">{menu.note}</p>
                  </div>

                  <LinkButton variant="link" className="mt-5 h-auto self-start px-0 font-bold" href={href} target="_blank" rel="noreferrer">
                    Abrir el menú completo <ArrowUpRight />
                  </LinkButton>
                </div>
              </article>
            );
          })}
        </div>

        <div className="mx-auto mt-10 flex max-w-2xl flex-col items-center justify-center gap-3 text-center sm:flex-row">
          <p className="text-sm text-muted-foreground">¿Sos cliente y querés aparecer acá?</p>
          <LinkButton
            variant="outline"
            size="sm"
            className="bg-background"
            href="https://wa.me/542324313123?text=Hola%2C%20quiero%20sumar%20mi%20men%C3%BA%20y%20mi%20comentario%20a%20los%20ejemplos%20de%20Snappy"
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle /> Sumá tu menú y tu comentario
          </LinkButton>
        </div>
      </div>
    </section>
  );
}
