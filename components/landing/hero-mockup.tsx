"use client";

import type { ReactNode } from "react";
import { Bike, Check, CheckCircle2, ChefHat, ShoppingBag, X } from "lucide-react";

import { CartProvider } from "@/context/CartContext";
import Portada from "@/components/templates/Portada";
import Argentina from "@/components/templates/Argentina";
import { cn } from "@/lib/cn";

// Portada de la home: tres celulares dibujados con código, con las plantillas REALES de Snappy en modo mockup
// (las mismas que se ven en Diseños del panel) y la pantalla de seguimiento copiada de CartFooter.
// No son links ni iframes: es solo la vista. Datos de ejemplo (fotos de Unsplash, como el panel).

const NOOP = () => {};
const SCREEN = 390; // ancho al que se dibuja cada pantalla antes de achicarla

const BURGER = {
  restaurant: {
    name: "Brasa Smash",
    description: "Buenas burgers. Sin vueltas.",
    address: "Calle 25 N° 1111",
    theme_color: "#1BB179",
    bg_color: "#F5F5EF",
    text_color: "#15160E",
    show_banner: true,
    show_promo: true,
    promo_message: "Hoy, tu segunda burger tiene 20% OFF",
    banner_url: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&q=80",
  },
  products: [
    { id: "b1", name: "Brasa Classic", description: "Carne smash, cheddar y salsa de la casa.", price: 9500, image_url: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&q=80", category_id: "cb1", es_destacado: true },
    { id: "b2", name: "Cheese & Bacon", description: "Doble carne, cheddar y panceta.", price: 11500, image_url: "https://images.unsplash.com/photo-1571091718767-18b5b1457add?w=300&q=80", category_id: "cb1" },
    { id: "b3", name: "Papas rústicas", description: "Con cheddar y verdeo.", price: 5200, image_url: "https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&q=80", category_id: "cb2" },
    { id: "b4", name: "Limonada", description: "Con menta y jengibre.", price: 3200, image_url: "https://images.unsplash.com/photo-1523677011781-c91d1bbe2f9e?w=300&q=80", category_id: "cb3" },
  ],
  categories: [
    { id: "cb1", name: "Burgers" },
    { id: "cb2", name: "Papas" },
    { id: "cb3", name: "Bebidas" },
  ],
};

const PIZZA = {
  restaurant: {
    name: "Pizzería Los Tíos",
    description: "Pizza a la piedra",
    theme_color: "#d32f2f",
    bg_color: "#ffffff",
    text_color: "#15160E",
    show_banner: true,
    hero_title: "Pizzas",
    hero_badge_text: "A la piedra",
    hero_badge_bg: "#F2B705",
    hero_badge_color: "#4a3600",
    banner_url: "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600&q=80",
  },
  products: [
    { id: "p1", name: "Muzzarella", description: "Salsa de tomate, muzzarella y orégano.", price: 10500, image_url: "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=300&q=80", category_id: "cp1" },
    { id: "p2", name: "Napolitana", description: "Con tomate en rodajas, ajo y perejil.", price: 11800, image_url: "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=300&q=80", category_id: "cp1" },
    { id: "p3", name: "Empanadas x6", description: "Carne cortada a cuchillo.", price: 5400, image_url: "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&q=80", category_id: "cp2" },
  ],
  categories: [
    { id: "cp1", name: "Pizzas" },
    { id: "cp2", name: "Empanadas" },
  ],
};

function Phone({ width, height, className, children }: { width: number; height: number; className?: string; children: ReactNode }) {
  const scale = width / SCREEN;
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none relative shrink-0 select-none rounded-[2.4rem] border-[8px] border-foreground bg-foreground shadow-lp-card", className)}
      style={{ width: width + 16, height: height + 16 }}
    >
      <div className="absolute left-1/2 top-1 z-20 h-4 w-16 -translate-x-1/2 rounded-full bg-foreground" />
      <div className="relative h-full w-full overflow-hidden rounded-[1.9rem] bg-white">
        <div className="origin-top-left" style={{ width: SCREEN, height: height / scale, transform: `scale(${scale})` }}>
          {children}
        </div>
      </div>
    </div>
  );
}

// Copia visual del seguimiento de pedido de CartFooter (delivery, "Preparando tu pedido").
function TrackingScreen() {
  const steps = [
    { label: "Pedido", icon: ShoppingBag },
    { label: "Recibido", icon: Check },
    { label: "Preparando", icon: ChefHat },
    { label: "En camino", icon: Bike },
    { label: "Entregado", icon: CheckCircle2 },
  ];
  const active = 2;
  const items = [
    { q: 1, name: "Cheese & Bacon", price: "$11.500" },
    { q: 2, name: "Papas rústicas", price: "$10.400" },
  ];
  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-slate-100 px-6 pt-10 text-center font-sans">
      <span className="absolute right-6 top-6 rounded-full border border-slate-200 bg-white p-2 shadow-sm">
        <X size={20} className="text-slate-600" />
      </span>
      <div className="-mx-6 -mt-2 mb-2 flex justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/delivery-hero.png" alt="" className="h-[240px] w-[75%] object-cover object-top" />
      </div>
      <div className="relative z-10 mt-1 rounded-[24px] border border-slate-100 bg-white p-5 shadow-sm">
        <div className="mb-3 flex justify-center">
          <span className="rounded-full bg-orange-100 px-4 py-1.5 text-[11px] font-black uppercase tracking-wide text-orange-700">
            Preparando tu pedido
          </span>
        </div>
        <div className="mb-5 flex w-full items-start px-1">
          {steps.flatMap((step, i) => {
            const Icon = step.icon;
            const done = i < active;
            const current = i === active;
            const out: ReactNode[] = [
              <div key={`s${i}`} className="flex flex-col items-center">
                <div className={cn("flex size-9 items-center justify-center rounded-full", done || current ? "bg-green-600" : "bg-slate-100")}>
                  {done ? <Check size={14} className="text-white" /> : <Icon size={14} className={current ? "text-white" : "text-slate-300"} />}
                </div>
                <span className={cn("mt-1 max-w-[44px] text-center text-[9px] font-bold leading-tight", i > active ? "text-slate-300" : "text-gray-600")}>
                  {step.label}
                </span>
              </div>,
            ];
            if (i < steps.length - 1) out.push(<div key={`l${i}`} className={cn("mt-[18px] h-0.5 flex-1", done ? "bg-green-600" : "bg-slate-200")} />);
            return out;
          })}
        </div>
        <div className="my-3 border-t border-slate-100" />
        <div className="space-y-2">
          {items.map((it) => (
            <div key={it.name} className="flex justify-between text-[13px] text-slate-600">
              <span>{it.q}x {it.name}</span>
              <span>{it.price}</span>
            </div>
          ))}
          <div className="flex justify-between text-[13px] text-slate-600">
            <span>Envío</span>
            <span>$500</span>
          </div>
          <div className="flex justify-between pt-1 text-[15px] font-black text-gray-900">
            <span>Total</span>
            <span>$22.400</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// Menú abierto desde el QR de una mesa: la plantilla muestra "Mesa 4" y abajo el botón del pedido.
function MesaScreen() {
  return (
    <div className="relative h-full overflow-hidden">
      <Argentina
        restaurant={PIZZA.restaurant}
        products={PIZZA.products}
        categories={PIZZA.categories}
        fetchedExtras={[]}
        isOpen
        onAddToCart={NOOP}
        setShowInfo={NOOP}
        isMockup
        mesaLabel="Mesa 4"
      />
      <div className="absolute inset-x-4 bottom-6 flex items-center justify-between rounded-2xl bg-black px-5 py-4 text-white shadow-2xl">
        <span className="flex items-center gap-2 text-[12px] font-black uppercase tracking-widest">
          <ShoppingBag size={16} /> Pedir a la Mesa 4
        </span>
        <span className="text-[14px] font-black">$22.300</span>
      </div>
    </div>
  );
}

export function HeroMockup() {
  return (
    <CartProvider>
      <div className="relative mx-auto flex h-[520px] w-full max-w-[590px] items-center justify-center overflow-hidden rounded-[2rem] border border-primary/10 bg-mint/75 shadow-lp-soft sm:h-[560px] sm:rounded-[2.5rem]">
        <Phone width={176} height={370} className="absolute left-[3%] top-[15%] hidden -rotate-6 sm:block">
          <MesaScreen />
        </Phone>
        <Phone width={176} height={370} className="absolute right-[3%] top-[15%] hidden rotate-6 sm:block">
          <TrackingScreen />
        </Phone>
        <Phone width={236} height={470} className="lp-float relative z-10">
          <Portada
            restaurant={BURGER.restaurant}
            products={BURGER.products}
            categories={BURGER.categories}
            fetchedExtras={[]}
            isOpen
            onAddToCart={NOOP}
            setShowInfo={NOOP}
            isMockup
          />
        </Phone>
      </div>
    </CartProvider>
  );
}
