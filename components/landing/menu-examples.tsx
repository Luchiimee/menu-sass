import { ArrowUpRight, MessageCircle, Sparkles } from "lucide-react";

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

        <div className={`mt-14 grid gap-14 lg:gap-20 ${cols}`}>
          {menus.map((menu) => {
            const href = `/${menu.slug}`;
            return (
              <article key={menu.slug} className="flex flex-col items-center text-center">
                <div className="group/menu relative">
                  <span
                    className={
                      menu.kind === "real"
                        ? "absolute -left-3 -top-3 z-20 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-lp-float"
                        : "absolute -left-3 -top-3 z-20 rounded-full bg-background px-3 py-1.5 text-xs font-bold text-foreground shadow-lp-float"
                    }
                  >
                    {menu.kind === "real" ? "Cliente real" : "Menú de ejemplo"}
                  </span>
                  <LiveMenuPeek
                    slug={menu.slug}
                    name={menu.name}
                    width={250}
                    height={400}
                    className="lp-float rounded-[1.8rem] transition-transform duration-300"
                  />
                  {/* Burbuja al costado del menú. Al pasar el mouse por el menú sube casi por fuera y se desvanece. */}
                  <figure className="pointer-events-none absolute -right-20 top-16 z-20 hidden w-60 rounded-2xl rounded-bl-md bg-card p-4 text-left shadow-lp-float ring-1 ring-foreground/5 transition-all duration-500 ease-out md:block md:group-hover/menu:-translate-y-40 md:group-hover/menu:translate-x-12 md:group-hover/menu:rotate-3 md:group-hover/menu:opacity-10">
                    {menu.author ? (
                      <>
                        <span className="mb-2 inline-block rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          Reseña de ejemplo
                        </span>
                        <blockquote className="text-sm leading-6 text-foreground/80">“{menu.note}”</blockquote>
                        <figcaption className="mt-2 text-xs font-bold text-foreground">{menu.author}</figcaption>
                      </>
                    ) : (
                      <>
                        <Sparkles className="mb-1.5 size-4 text-primary" />
                        <p className="text-sm leading-6 text-muted-foreground">{menu.note}</p>
                      </>
                    )}
                  </figure>
                </div>

                <div className="mt-8 flex max-w-xs flex-col items-center">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">{menu.rubro}</p>
                  <h3 className="mt-1 font-display text-xl font-bold tracking-tight">{menu.name}</h3>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground md:hidden">
                    {menu.author ? `“${menu.note}” — ${menu.author} (reseña de ejemplo)` : menu.note}
                  </p>
                  <LinkButton variant="link" className="mt-3 h-auto px-0 font-bold" href={href} target="_blank" rel="noreferrer">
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
