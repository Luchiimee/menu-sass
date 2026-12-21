import { ArrowUpRight, MessageCircle, Plus, Quote, Store } from "lucide-react";

import { SectionHeading } from "@/components/landing/brand";
import { LinkButton } from "@/components/landing/button";
import type { ShowcaseMenu } from "@/lib/landingShowcase";
import { formatARS } from "@/lib/plans";

function titleCase(s: string) {
  return s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s;
}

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
          description="Abrí un menú real como lo haría tu cliente: categorías, productos y pedido en pocos toques. Lo que ves en cada tarjeta sale del menú en vivo."
        />

        <div className={`mt-12 grid gap-6 ${cols}`}>
          {menus.map((menu) => {
            const href = `/${menu.slug}`;
            return (
              <article
                key={menu.slug}
                className="group overflow-hidden rounded-[1.75rem] border border-border/80 bg-card shadow-lp-soft transition duration-300 hover:-translate-y-1 hover:shadow-lp-card"
              >
                <a href={href} target="_blank" rel="noreferrer" className="relative block h-56 overflow-hidden bg-mint" tabIndex={-1} aria-hidden="true">
                  {menu.cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={menu.cover}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="dot-grid flex h-full items-center justify-center">
                      <Store className="size-12 text-primary/50" />
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-foreground/60 to-transparent" />
                  <span
                    className={
                      menu.kind === "real"
                        ? "absolute left-5 top-5 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-sm"
                        : "absolute left-5 top-5 rounded-full bg-background/95 px-3 py-1.5 text-xs font-bold text-foreground shadow-sm"
                    }
                  >
                    {menu.kind === "real" ? "Cliente real" : "Menú de ejemplo"}
                  </span>
                  <span className="absolute bottom-5 left-5 rounded-full bg-brand px-3 py-1.5 text-xs font-bold text-accent-foreground">
                    {menu.rubro}
                  </span>
                </a>

                <div className="p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {menu.logo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={menu.logo} alt="" loading="lazy" className="size-11 shrink-0 rounded-full border border-border object-cover" />
                      ) : null}
                      <h3 className="truncate font-display text-xl font-bold tracking-tight">{menu.name}</h3>
                    </div>
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Abrir el menú de ${menu.name}`}
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-primary"
                    >
                      <ArrowUpRight className="size-4" />
                    </a>
                  </div>

                  {menu.categories.length ? (
                    <div className="mt-5 flex gap-2 overflow-hidden">
                      {menu.categories.map((category, index) => (
                        <span
                          key={category}
                          className={
                            index === 0
                              ? "shrink-0 rounded-full bg-foreground px-3 py-1.5 text-xs font-semibold text-background"
                              : "shrink-0 rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-foreground"
                          }
                        >
                          {titleCase(category)}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <div className="mt-5 space-y-3">
                    {menu.products.slice(0, 2).map((product) => (
                      <div
                        key={product.name}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 px-4 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {product.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={product.image} alt="" loading="lazy" className="size-10 shrink-0 rounded-xl object-cover" />
                          ) : null}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{titleCase(product.name)}</p>
                            {product.price !== null ? (
                              <p className="mt-0.5 text-sm font-bold text-primary">{formatARS(product.price)}</p>
                            ) : null}
                          </div>
                        </div>
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
                          <Plus className="size-3.5" />
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 flex gap-3 rounded-2xl bg-secondary/80 p-4">
                    <Quote className="mt-0.5 size-4 shrink-0 fill-current text-primary" />
                    <p className="text-sm leading-6 text-muted-foreground">{menu.note}</p>
                  </div>

                  <LinkButton variant="link" className="mt-5 h-auto px-0 font-bold" href={href} target="_blank" rel="noreferrer">
                    Ver el menú en vivo <ArrowUpRight />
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
