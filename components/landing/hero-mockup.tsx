import { ChefHat, CircleCheck, Search, Send, ShoppingBag, Truck } from "lucide-react";
import type { ReactNode } from "react";

import type { ShowcaseMenu, ShowcaseProduct } from "@/lib/landingShowcase";
import { formatARS } from "@/lib/plans";
import { cn } from "@/lib/cn";

// Mockup de la portada dibujado con código: el teléfono del frente muestra un menú real (productos, fotos y
// precios salen de la base, ver lib/landingShowcase.ts). Se ve nítido en cualquier pantalla y no queda viejo.

function titleCase(s: string) {
  return s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s;
}

function Phone({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-[2.2rem] border-[7px] border-foreground bg-card shadow-lp-card",
        className,
      )}
    >
      <div className="absolute left-1/2 top-1.5 z-20 h-4 w-16 -translate-x-1/2 rounded-full bg-foreground" />
      <div className="h-full overflow-hidden pt-7">{children}</div>
    </div>
  );
}

function MenuScreen({ menu }: { menu: ShowcaseMenu }) {
  const products = menu.products.slice(0, 4);
  return (
    <div className="flex h-full flex-col">
      <div className="relative h-20 shrink-0 bg-mint">
        {menu.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={menu.cover} alt="" className="h-full w-full object-cover" fetchPriority="high" />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-foreground/50 to-transparent" />
      </div>
      <div className="-mt-6 flex items-end gap-2 px-3">
        {menu.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={menu.logo} alt="" className="relative size-12 rounded-full border-2 border-card bg-card object-cover" />
        ) : (
          <span className="relative flex size-12 items-center justify-center rounded-full border-2 border-card bg-primary font-display text-lg font-bold text-primary-foreground">
            {menu.name.charAt(0)}
          </span>
        )}
        <p className="truncate pb-1 font-display text-sm font-bold">{menu.name}</p>
      </div>
      <div className="mx-3 mt-3 flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-[10px] text-muted-foreground">
        <Search className="size-3" /> Buscar productos
      </div>
      <div className="mt-2.5 flex gap-1.5 overflow-hidden px-3">
        {menu.categories.map((c, i) => (
          <span
            key={c}
            className={cn(
              "shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold",
              i === 0 ? "bg-foreground text-background" : "bg-secondary text-secondary-foreground",
            )}
          >
            {titleCase(c)}
          </span>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 px-3">
        {products.map((p) => (
          <ProductCard key={p.name} product={p} />
        ))}
      </div>
    </div>
  );
}

function ProductCard({ product }: { product: ShowcaseProduct }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
      <div className="aspect-square bg-secondary">
        {product.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.image} alt="" className="h-full w-full object-cover" />
        ) : null}
      </div>
      <div className="p-1.5">
        <p className="line-clamp-2 text-[9px] font-semibold leading-tight">{titleCase(product.name)}</p>
        <div className="mt-1 flex items-center justify-between">
          {product.price !== null ? (
            <span className="text-[10px] font-bold text-primary">{formatARS(product.price)}</span>
          ) : (
            <span />
          )}
          <span className="flex size-4 items-center justify-center rounded-full bg-foreground text-[10px] leading-none text-background">
            +
          </span>
        </div>
      </div>
    </div>
  );
}

function ListScreen({ menu }: { menu: ShowcaseMenu }) {
  return (
    <div className="flex h-full flex-col bg-foreground px-3 text-background">
      <p className="text-center font-display text-sm font-bold">{menu.name}</p>
      <p className="mt-0.5 text-center text-[9px] text-background/60">Delivery · Retiro · Mesa</p>
      <div className="mt-3 flex gap-1.5 overflow-hidden">
        {menu.categories.map((c, i) => (
          <span
            key={c}
            className={cn(
              "shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold",
              i === 0 ? "bg-brand text-accent-foreground" : "bg-background/10",
            )}
          >
            {titleCase(c)}
          </span>
        ))}
      </div>
      <div className="mt-3 space-y-2">
        {menu.products.slice(0, 5).map((p) => (
          <div key={p.name} className="flex items-center justify-between rounded-xl bg-background/10 px-2.5 py-2">
            <div className="min-w-0">
              <p className="truncate text-[10px] font-semibold">{titleCase(p.name)}</p>
              {p.price !== null ? <p className="text-[10px] font-bold text-brand">{formatARS(p.price)}</p> : null}
            </div>
            <span className="flex size-4 items-center justify-center rounded-full bg-background text-[10px] leading-none text-foreground">
              +
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TrackingScreen() {
  const steps = [
    { icon: Send, label: "Pedido enviado", done: true },
    { icon: CircleCheck, label: "Confirmado", done: true },
    { icon: ChefHat, label: "En preparación", done: true, current: true },
    { icon: Truck, label: "En camino", done: false },
    { icon: ShoppingBag, label: "Entregado", done: false },
  ];
  return (
    <div className="flex h-full flex-col px-3">
      <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Pedido #4F2A</p>
      <p className="mt-1 font-display text-sm font-bold">Tu pedido está en preparación</p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
        <div className="lp-progress h-full w-3/5 rounded-full bg-primary" />
      </div>
      <div className="mt-4 space-y-3">
        {steps.map((s) => (
          <div key={s.label} className="flex items-center gap-2">
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full",
                s.done ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground",
                s.current && "ring-4 ring-primary/20",
              )}
            >
              <s.icon className="size-3" />
            </span>
            <span className={cn("text-[10px] font-semibold", !s.done && "text-muted-foreground")}>{s.label}</span>
          </div>
        ))}
      </div>
      <div className="mt-auto mb-4 rounded-xl bg-mint p-2.5 text-[9px] font-semibold text-secondary-foreground">
        Te avisamos acá cuando salga. No hace falta preguntar por WhatsApp.
      </div>
    </div>
  );
}

export function HeroMockup({ menus }: { menus: ShowcaseMenu[] }) {
  const photo = menus.find((m) => m.products.some((p) => p.image)) ?? menus[0];
  const list = menus.find((m) => m !== photo) ?? null;

  return (
    <div
      role="img"
      aria-label={photo ? `Menú digital de ${photo.name} en un celular, junto a la carta y al seguimiento de un pedido` : "Menú digital de Snappy en un celular"}
      className="relative mx-auto flex h-[500px] w-full max-w-[560px] items-center justify-center overflow-hidden rounded-[2rem] border border-primary/10 bg-mint/75 shadow-lp-soft sm:h-[540px] sm:rounded-[2.5rem]"
    >
      {list ? (
        <Phone className="absolute left-[4%] top-[17%] hidden h-[380px] w-[180px] -rotate-6 opacity-95 sm:block">
          <ListScreen menu={list} />
        </Phone>
      ) : null}
      <Phone className="absolute right-[4%] top-[17%] hidden h-[380px] w-[180px] rotate-6 opacity-95 sm:block">
        <TrackingScreen />
      </Phone>
      <Phone className="lp-float relative z-10 h-[440px] w-[230px] sm:h-[470px] sm:w-[240px]">
        {photo ? <MenuScreen menu={photo} /> : <TrackingScreen />}
      </Phone>
    </div>
  );
}
