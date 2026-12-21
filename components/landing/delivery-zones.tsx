import { ArrowRight, Check, MapPin, Store, Truck } from "lucide-react";

import { SectionHeading } from "@/components/landing/brand";
import { LinkButton } from "@/components/landing/button";

export function DeliveryZones() {
  return (
    <section id="delivery" className="scroll-mt-24 px-5 pb-20 sm:px-8 sm:pb-28 lg:px-10">
      <div className="mx-auto grid max-w-7xl items-center gap-10 rounded-[2rem] border border-border bg-mint/35 p-6 sm:p-10 lg:grid-cols-2 lg:gap-16 lg:p-14">
        <div>
          <SectionHeading
            eyebrow="Delivery por zonas"
            title="Llegá más lejos. Cobrá cada envío como corresponde."
            description="Definí dos zonas por radio y asigná un precio a cada una. Tu cliente ve el costo exacto antes de confirmar el pedido."
            align="left"
          />
          <div className="mt-7 space-y-3">
            <div className="rounded-2xl border border-primary/20 bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-bold">Zona 1 · Cerca de tu local</h3>
                <span className="shrink-0 rounded-full bg-mint px-3 py-1 text-sm font-bold text-primary">
                  $500
                </span>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                Hasta 2 km. Un precio accesible para los pedidos del barrio.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-bold">Zona 2 · Llegá más lejos</h3>
                <span className="shrink-0 rounded-full bg-peach px-3 py-1 text-sm font-bold">
                  $900
                </span>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                Hasta 5 km. Fijá una tarifa para ampliar tu alcance.
              </p>
            </div>
          </div>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">
            Distancias y precios ilustrativos, como en nuestra demo. Vos elegís los radios y las
            tarifas de tu negocio.
          </p>
          <LinkButton size="lg" className="mt-7" href="https://snappy.uno/register">
              Probar 14 días gratis <ArrowRight />
            </LinkButton>
          <p className="mt-3 text-xs text-muted-foreground">Disponible en GO y Plus.</p>
        </div>

        <figure className="min-w-0 overflow-hidden rounded-[1.75rem] border border-border bg-card shadow-lp-soft">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
            <span className="flex items-center gap-2 text-sm font-bold">
              <Truck className="size-4 text-primary" /> Tu alcance de delivery
            </span>
            <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-muted-foreground">
              Ejemplo
            </span>
          </div>
          <div
            role="img"
            aria-label="Ilustración de dos zonas circulares de delivery alrededor de tu local: zona 1 hasta 2 kilómetros y zona 2 hasta 5 kilómetros."
            className="dot-grid relative mx-auto aspect-square w-full max-w-[420px]"
          >
            <div className="absolute inset-[8%] rounded-full border-2 border-dashed border-foreground/25 bg-peach/45" />
            <div className="absolute inset-[27%] rounded-full border-2 border-primary/50 bg-mint" />
            <span className="absolute left-1/2 top-[13%] -translate-x-1/2 rounded-full bg-card px-3 py-1.5 text-xs font-bold shadow-sm">
              Zona 2 · hasta 5 km
            </span>
            <span className="absolute left-1/2 top-[31%] -translate-x-1/2 whitespace-nowrap rounded-full bg-card px-3 py-1.5 text-xs font-bold text-primary shadow-sm">
              Zona 1 · hasta 2 km
            </span>
            <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lp-float">
                <Store className="size-7" />
              </span>
              <span className="rounded-full bg-card px-3 py-1 text-xs font-bold shadow-sm">
                Tu local
              </span>
            </div>
            <span className="absolute left-[31%] top-[58%] flex size-9 items-center justify-center rounded-full border border-primary/20 bg-card text-primary shadow-sm">
              <MapPin className="size-5" />
            </span>
            <span className="absolute right-[17%] top-[60%] flex size-10 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm">
              <MapPin className="size-5" />
            </span>
            <div className="absolute bottom-[12%] left-1/2 flex -translate-x-1/2 items-center gap-4 whitespace-nowrap text-xs font-semibold">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-primary" /> $500
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-foreground" /> $900
              </span>
            </div>
          </div>
          <figcaption className="mx-5 mb-5 flex items-start gap-3 rounded-2xl bg-secondary p-4">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check className="size-4" />
            </span>
            <div>
              <p className="text-sm font-bold">Sin sorpresas al confirmar</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                El envío de la zona correspondiente se incluye en el total del pedido.
              </p>
            </div>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
