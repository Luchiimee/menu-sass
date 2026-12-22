import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  CalendarCheck,
  Check,
  ChefHat,
  ChevronDown,
  CircleCheck,
  ClipboardList,
  Clock3,
  CreditCard,
  Link2,
  MessageCircle,
  PackageOpen,
  QrCode,
  Send,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  TicketPercent,
  Truck,
  WalletCards,
} from "lucide-react";

import { HeroMockup } from "@/components/landing/hero-mockup";
import { FloatingWhatsApp } from "@/components/landing/floating-whatsapp";
import { PLAN_PRICES, PLAN_ORIGINAL_PRICES, formatARS } from "@/lib/plans";
import { RUBROS, RUBRO_PATH } from "@/lib/rubros";
import type { ShowcaseMenu } from "@/lib/landingShowcase";
import { SectionHeading, SnappyLogo, SnappyMark } from "@/components/landing/brand";
import { DeliveryZones } from "@/components/landing/delivery-zones";
import { MenuExamples } from "@/components/landing/menu-examples";
import { SiteHeader } from "@/components/landing/site-header";
import { LinkButton } from "@/components/landing/button";

const registerUrl = "/register";
const whatsappUrl =
  "https://wa.me/542324313123?text=Hola%2C%20quiero%20conocer%20m%C3%A1s%20sobre%20Snappy";

const steps = [
  {
    number: "01",
    icon: ClipboardList,
    title: "Cargá tu menú",
    description: "Sumá productos, fotos, precios y categorías desde un panel simple.",
  },
  {
    number: "02",
    icon: QrCode,
    title: "Compartí tu QR o link",
    description: "Poné el QR en tus mesas o llevá tu menú a WhatsApp e Instagram.",
  },
  {
    number: "03",
    icon: BellRing,
    title: "Recibí y gestioná pedidos",
    description: "Cada pedido llega ordenado a tu panel para que tu equipo siga su avance.",
  },
];

const features = [
  {
    icon: Smartphone,
    title: "Menú siempre actualizado",
    description: "Cambiá precios, stock y fotos en minutos. Sin apps, PDFs ni diseñadores.",
  },
  {
    icon: QrCode,
    title: "QR por mesa",
    description:
      "Un QR para cada mesa. Tus clientes escanean, ven el menú y piden desde su celular. Identificá de qué mesa llega cada pedido y organizá mejor la atención en tu salón.",
  },
  {
    icon: CalendarCheck,
    title: "Reservas sin llamadas",
    description: "Recibí reservas online y confirmalas desde el mismo panel de gestión.",
  },
  {
    icon: CreditCard,
    title: "Cobros con Mercado Pago",
    description: "Recibí pedidos ya pagos, con el costo de envío incluido en el total.",
  },
  {
    icon: TicketPercent,
    title: "Cupones y descuentos",
    description: "Creá promociones con límites y vencimientos para hacer volver a tus clientes.",
  },
  {
    icon: Link2,
    title: "SnappyLinks incluido",
    description: "Reuní tu menú, WhatsApp, redes y delivery en una página con tu identidad.",
  },
];

const plans = [
  {
    name: "Light",
    subtitle: "Para empezar",
    previousPrice: formatARS(PLAN_ORIGINAL_PRICES.light),
    price: formatARS(PLAN_PRICES.light),
    label: "Simple y directo",
    featured: false,
    includes: null as string | null,
    features: [
      "Hasta 20 productos",
      "Catálogo digital interactivo",
      "Código QR para tu local",
      "Pedidos directos a WhatsApp",
      "SnappyLinks: hasta 2 enlaces",
    ],
  },
  {
    name: "GO",
    subtitle: "Más potencia",
    previousPrice: formatARS(PLAN_ORIGINAL_PRICES.go),
    price: formatARS(PLAN_PRICES.go),
    label: "Más popular",
    featured: true,
    includes: "Todo lo de Light, más:",
    features: [
      "Hasta 60 productos",
      "Imágenes y videos en tu menú",
      "Pedidos al panel o WhatsApp",
      "Seguimiento en vivo para el cliente",
      "Cupones, comandas y tickets",
      "Mercado Pago y delivery por zonas",
    ],
  },
  {
    name: "Plus",
    subtitle: "Profesional",
    previousPrice: formatARS(PLAN_ORIGINAL_PRICES.plus),
    price: formatARS(PLAN_PRICES.plus),
    label: "Gestión completa",
    featured: false,
    includes: "Todo lo de GO, más:",
    features: [
      "Productos ilimitados",
      "Caja y métricas de venta",
      "Gestión de mesas y salón",
      "Acceso a todas las plantillas",
      "SnappyLinks: hasta 6 enlaces",
    ],
  },
];

const faqs = [
  {
    question: "¿Snappy cobra comisión por mis ventas?",
    answer:
      "No. Pagás una suscripción mensual fija y Snappy no cobra comisión por tus ventas. Si cobrás online, Mercado Pago aplica su propia comisión por procesar el pago.",
  },
  {
    question: "¿Mis clientes tienen que descargar una app?",
    answer:
      "No. El menú se abre desde cualquier navegador. Tus clientes escanean el QR o entran al link y ya pueden ver productos, reservar o pedir.",
  },
  {
    question: "¿Hay una app de Snappy para mi celular?",
    answer:
      "Estamos terminando la app de Snappy para Android, para que gestiones pedidos, caja y menú desde el celular. Muy pronto vas a poder descargarla desde Google Play. Mientras tanto, el panel funciona perfecto desde el navegador de tu celular.",
  },
  {
    question: "¿Cómo recibo los pedidos?",
    answer:
      "Según tu plan, los pedidos llegan a tu panel de gestión y también pueden enviarse con el detalle a WhatsApp. Desde el panel seguís cada estado.",
  },
  {
    question: "¿Puedo cobrar el envío por zonas?",
    answer:
      "Sí. En GO y Plus podés definir dos zonas por distancia y asignar un precio a cada una. El cliente ve el costo antes de confirmar.",
  },
  {
    question: "¿Puedo cancelar cuando quiera?",
    answer:
      "Sí. Podés cancelar en cualquier momento desde los ajustes de tu panel, sin trámites complicados.",
  },
];

export function LandingV2({ menus }: { menus: ShowcaseMenu[] }) {
  return (
    <div id="inicio" className="lp min-h-screen bg-background text-foreground">
      <SiteHeader />

      <main>
        <section className="hero-surface relative overflow-hidden">
          <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 pb-16 pt-10 sm:px-8 sm:pb-20 sm:pt-14 lg:grid-cols-[1.02fr_0.98fr] lg:gap-4 lg:px-10 lg:pb-24 lg:pt-16">
            <div className="relative z-10 max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-card/80 px-3.5 py-2 text-xs font-bold text-secondary-foreground shadow-sm">
                <Sparkles className="size-3.5 text-primary" />
                Para gastronomía, kioscos, dietéticas y más
              </div>
              <h1 className="mt-6 text-balance font-display text-[2.55rem] font-bold leading-[1.05] tracking-[-0.06em] sm:text-6xl lg:text-[4.15rem]">
                Menú digital con QR, pedidos y reservas.{" "}
                <span className="text-primary">Todo en un solo lugar.</span>
              </h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
                Tus clientes piden desde el celular y vos gestionás todo desde un panel. Sin apps,
                sin PDFs y{" "}
                <strong className="font-bold text-foreground">
                  sin comisión de Snappy por venta.
                </strong>
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <LinkButton size="lg" className="group" href={registerUrl}>
                    Probar 14 días gratis
                    <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
                  </LinkButton>
                <LinkButton size="lg" variant="outline" href="#ejemplos">
                    Ver menú de ejemplo <ArrowUpRight />
                  </LinkButton>
              </div>
              <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-muted-foreground sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="size-4 text-primary" /> Sin tarjeta
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="size-4 text-primary" /> Listo en minutos
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="size-4 text-primary" /> Cancelá cuando quieras
                </span>
              </div>
            </div>

            <div className="relative mx-auto w-full max-w-[590px] lg:mx-0">
              <div className="dot-grid absolute -right-10 -top-10 h-48 w-48 rounded-full opacity-70" />
              <HeroMockup />
              <div className="lp-pop absolute -left-2 bottom-8 z-20 flex items-center gap-3 rounded-2xl border border-border/70 bg-card p-3.5 shadow-lp-float sm:-left-6 sm:bottom-14 sm:p-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand text-accent-foreground">
                  <ShoppingBag className="size-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">Nuevo pedido</p>
                  <p className="mt-0.5 text-sm font-bold">Mesa 4 · $31.000</p>
                </div>
                <CircleCheck className="ml-1 size-5 text-primary" />
              </div>
              <div className="absolute -right-1 top-8 z-20 hidden items-center gap-2 rounded-full border border-border/70 bg-card px-4 py-2.5 text-xs font-bold shadow-lp-float sm:flex lg:-right-4">
                <span className="size-2 rounded-full bg-primary" /> Pedidos en tiempo real
              </div>
            </div>
          </div>
        </section>

        <section aria-label="Beneficios principales" className="border-y border-border/80 bg-card">
          <div className="mx-auto grid max-w-6xl gap-5 px-5 py-7 sm:grid-cols-3 sm:px-8 lg:px-10">
            {[
              {
                icon: WalletCards,
                title: "Suscripción fija",
                text: "Sin comisión de Snappy por venta",
              },
              {
                icon: Smartphone,
                title: "Sin descargas",
                text: "Se abre desde cualquier navegador",
              },
              {
                icon: Clock3,
                title: "14 días gratis",
                text: "Probá todas las funciones de tu plan",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="flex items-center justify-start gap-3 sm:justify-center"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                  <item.icon className="size-5" />
                </span>
                <div>
                  <p className="text-sm font-bold">{item.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">{item.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="como-funciona" className="scroll-mt-24 py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
            <SectionHeading
              eyebrow="Así de simple"
              title={
                <>
                  De tu carta a un pedido, <span className="text-primary">en tres pasos.</span>
                </>
              }
              description="No necesitás conocimientos técnicos. Configurás tu negocio una vez y Snappy hace que pedir sea fácil para todos."
            />
            <div className="relative mt-12 grid gap-5 lg:grid-cols-3">
              <div className="absolute left-[16%] right-[16%] top-12 hidden border-t-2 border-dashed border-primary/25 lg:block" />
              {steps.map((step) => (
                <article
                  key={step.number}
                  className="relative rounded-[1.75rem] border border-border/80 bg-card p-7 shadow-lp-soft sm:p-8"
                >
                  <div className="flex items-center justify-between">
                    <span className="relative z-10 flex size-14 items-center justify-center rounded-2xl bg-mint text-primary">
                      <step.icon className="size-6" />
                    </span>
                    <span className="font-display text-4xl font-bold tracking-tight text-secondary">
                      {step.number}
                    </span>
                  </div>
                  <h3 className="mt-7 font-display text-xl font-bold tracking-tight">
                    {step.title}
                  </h3>
                  <p className="mt-3 leading-7 text-muted-foreground">{step.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <MenuExamples menus={menus} />

        <section id="funcionalidades" className="scroll-mt-24 py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
            <SectionHeading
              eyebrow="Funcionalidades"
              title="Menos tareas manuales. Más tiempo para tu negocio."
              description="Las herramientas justas para vender, cobrar y atender mejor, sin sumar sistemas que después tengas que aprender a usar."
            />
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((feature, index) => (
                <article
                  key={feature.title}
                  className="group rounded-[1.5rem] border border-border/80 bg-card p-6 transition duration-300 hover:-translate-y-1 hover:border-primary/25 hover:shadow-lp-soft sm:p-7"
                >
                  <div className="flex items-start justify-between">
                    <span
                      className={
                        index % 3 === 1
                          ? "flex size-11 items-center justify-center rounded-2xl bg-peach text-foreground"
                          : "flex size-11 items-center justify-center rounded-2xl bg-mint text-primary"
                      }
                    >
                      <feature.icon className="size-5" />
                    </span>
                    <ArrowUpRight className="size-4 text-border transition-colors group-hover:text-primary" />
                  </div>
                  <h3 className="mt-6 font-display text-lg font-bold tracking-tight">
                    {feature.title}
                  </h3>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">
                    {feature.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="px-5 pb-20 sm:px-8 sm:pb-28 lg:px-10">
          <div className="mx-auto grid max-w-7xl overflow-hidden rounded-[2rem] bg-foreground shadow-lp-card lg:grid-cols-[0.9fr_1.1fr]">
            <div className="flex flex-col justify-center p-7 sm:p-12 lg:p-16">
              <SectionHeading
                eyebrow="Seguimiento en vivo"
                title="Todos saben qué sigue, sin preguntar por WhatsApp."
                description="El pedido avanza y tu cliente lo ve. Vos ordenás la cocina, el salón y las entregas desde un mismo lugar."
                align="left"
                inverted
              />
              <div className="mt-8 space-y-4">
                {[
                  "Estados claros para cliente y equipo",
                  "Delivery con costo calculado por zonas",
                  "Pedidos online ya pagos con Mercado Pago",
                ].map((item) => (
                  <div key={item} className="flex items-center gap-3 text-sm text-background/85">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand/15 text-brand">
                      <Check className="size-3.5" />
                    </span>
                    {item}
                  </div>
                ))}
              </div>
              <LinkButton variant="secondary"
                size="lg"
                className="mt-9 w-fit bg-background text-foreground hover:bg-background/90" href={registerUrl}>
                  Empezar ahora <ArrowRight />
                </LinkButton>
            </div>

            <div className="dot-grid flex items-center justify-center bg-foreground/95 p-6 sm:p-12 lg:p-16">
              <div className="w-full max-w-md rounded-[1.75rem] border border-background/10 bg-card p-6 text-card-foreground shadow-lp-float sm:p-7">
                <div className="flex items-center justify-between gap-4 border-b border-border pb-5">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">
                      Pedido #4F2A
                    </p>
                    <p className="mt-2 font-display text-lg font-bold">Doble cheddar + papas</p>
                  </div>
                  <span className="rounded-full bg-peach px-3 py-1.5 text-xs font-bold">
                    Delivery
                  </span>
                </div>
                <div className="mt-6 space-y-0">
                  {[
                    {
                      icon: Send,
                      title: "Pedido recibido",
                      text: "El cliente confirmó desde el menú",
                      done: true,
                    },
                    {
                      icon: CircleCheck,
                      title: "Confirmado",
                      text: "El local aceptó el pedido",
                      done: true,
                    },
                    {
                      icon: ChefHat,
                      title: "En preparación",
                      text: "La cocina está trabajando",
                      done: true,
                    },
                    {
                      icon: Truck,
                      title: "En camino",
                      text: "El repartidor ya salió",
                      done: false,
                    },
                    {
                      icon: PackageOpen,
                      title: "Entregado",
                      text: "El cliente recibe su pedido",
                      done: false,
                    },
                  ].map((status, index, statuses) => (
                    <div key={status.title} className="relative flex gap-4 pb-6 last:pb-0">
                      {index < statuses.length - 1 ? (
                        <span
                          className={
                            status.done
                              ? "absolute bottom-0 left-[1.05rem] top-10 w-px bg-primary/35"
                              : "absolute bottom-0 left-[1.05rem] top-10 w-px bg-border"
                          }
                        />
                      ) : null}
                      <span
                        className={
                          status.done
                            ? "relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
                            : "relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground"
                        }
                      >
                        <status.icon className="size-4" />
                      </span>
                      <div className="pt-0.5">
                        <p className="text-sm font-bold">{status.title}</p>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">
                          {status.text}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <DeliveryZones />

        <section
          id="precios"
          className="scroll-mt-24 border-y border-border/70 bg-mint/35 py-20 sm:py-28"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
            <SectionHeading
              eyebrow="Planes y precios"
              title="Elegí hoy. Crecé cuando lo necesites."
              description="14 días gratis en todos los planes. Sin tarjeta y sin comisión de Snappy por tus ventas."
            />
            <div className="mt-12 grid items-stretch gap-6 lg:grid-cols-3">
              {plans.map((plan) => (
                <article
                  key={plan.name}
                  className={
                    plan.featured
                      ? "relative flex flex-col rounded-[1.75rem] border-2 border-primary bg-card p-7 shadow-lp-card sm:p-8"
                      : "relative flex flex-col rounded-[1.75rem] border border-border/80 bg-card p-7 shadow-lp-soft sm:p-8"
                  }
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="font-display text-2xl font-bold tracking-tight">
                        {plan.name}
                      </h3>
                      <p className="mt-1 text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
                        {plan.subtitle}
                      </p>
                    </div>
                    <span
                      className={
                        plan.featured
                          ? "rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                          : "rounded-full bg-secondary px-3 py-1.5 text-xs font-bold text-secondary-foreground"
                      }
                    >
                      {plan.label}
                    </span>
                  </div>
                  <div className="mt-8 border-b border-border pb-7">
                    <div className="flex items-center gap-2">
                      <p className="text-sm text-muted-foreground line-through">
                        {plan.previousPrice}
                      </p>
                      <span className="rounded-full bg-peach px-2 py-0.5 text-[0.65rem] font-bold">
                        Precio promocional
                      </span>
                    </div>
                    <p className="mt-2 font-display text-[2.6rem] font-bold leading-none tracking-[-0.055em]">
                      {plan.price}
                      <span className="ml-1 text-sm font-medium tracking-normal text-muted-foreground">
                        /mes
                      </span>
                    </p>
                  </div>
                  {plan.includes ? (
                    <p className="mt-7 text-sm font-bold text-foreground">{plan.includes}</p>
                  ) : null}
                  <ul className={plan.includes ? "mt-4 flex-1 space-y-4" : "mt-7 flex-1 space-y-4"}>
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-3 text-sm leading-6">
                        <span className="mt-1 flex size-4 shrink-0 items-center justify-center rounded-full bg-mint text-primary">
                          <Check className="size-3" />
                        </span>
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <LinkButton size="lg"
                    variant={plan.featured ? "default" : "outline"}
                    className="mt-8 w-full" href={registerUrl}>
                      Probar 14 días gratis <ArrowRight />
                    </LinkButton>
                </article>
              ))}
            </div>
            <p className="mx-auto mt-8 max-w-2xl text-center text-xs leading-5 text-muted-foreground">
              Los cobros online están disponibles en GO y Plus. Mercado Pago aplica su propia
              comisión por procesar los pagos.
            </p>
          </div>
        </section>

        <section id="preguntas" className="scroll-mt-24 py-20 sm:py-28">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 sm:px-8 lg:grid-cols-[0.75fr_1.25fr] lg:gap-16 lg:px-10">
            <div>
              <SectionHeading
                eyebrow="Preguntas frecuentes"
                title="Antes de empezar, que no queden dudas."
                description="Y si querés hablar con una persona, estamos a un mensaje de distancia."
                align="left"
              />
              <LinkButton variant="outline" className="mt-7" href={whatsappUrl} target="_blank" rel="noreferrer">
                  <MessageCircle /> Escribinos por WhatsApp
                </LinkButton>
            </div>
            <div className="w-full divide-y divide-border/90 border-y border-border/90">
              {faqs.map((faq) => (
                <details key={faq.question} className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 font-display text-base font-semibold transition-colors hover:text-primary sm:text-lg [&::-webkit-details-marker]:hidden">
                    {faq.question}
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="max-w-2xl pb-6 pr-6 text-sm leading-7 text-muted-foreground sm:text-base">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section id="cierre" className="px-5 pb-10 sm:px-8 sm:pb-14 lg:px-10">
          <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-primary px-6 py-14 text-center shadow-lp-card sm:px-12 sm:py-20">
            <div className="dot-grid absolute inset-0 opacity-25" />
            <span className="relative mx-auto flex size-16 items-center justify-center rounded-2xl bg-background shadow-lp-float"><SnappyMark className="h-10" /></span>
            <h2 className="relative mx-auto mt-6 max-w-3xl text-balance font-display text-3xl font-bold leading-tight tracking-[-0.05em] text-primary-foreground sm:text-5xl">
              Tu próximo pedido puede entrar por acá.
            </h2>
            <p className="relative mx-auto mt-5 max-w-xl text-base leading-7 text-primary-foreground/80 sm:text-lg">
              Creá tu menú, compartí tu link y probá Snappy durante 14 días. Sin tarjeta.
            </p>
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
              <LinkButton size="xl"
                variant="secondary"
                className="bg-background text-foreground hover:bg-background/90" href={registerUrl}>
                  Crear mi menú gratis <ArrowRight />
                </LinkButton>
              <LinkButton size="xl"
                variant="outline"
                className="border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground" href="/demo" target="_blank" rel="noreferrer">
                  Ver la demo <ArrowUpRight />
                </LinkButton>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/80">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-10 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-10">
          <div>
            <a
              href="#inicio"
              aria-label="Snappy, volver al inicio"
              className="inline-flex rounded-full"
            >
              <SnappyLogo compact />
            </a>
            <p className="mt-3 text-sm text-muted-foreground">Tu negocio digital, sin vueltas.</p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold text-muted-foreground">
            <a href="#funcionalidades" className="hover:text-foreground">
              Funcionalidades
            </a>
            <a href="#precios" className="hover:text-foreground">
              Precios
            </a>
            <Link href="/terminos" className="hover:text-foreground">
              Términos
            </Link>
            <Link href="/privacy" className="hover:text-foreground">
              Privacidad
            </Link>
            <Link href="/login" className="hover:text-foreground">
              Iniciar sesión
            </Link>
          </div>
          <nav aria-label="Menú digital por rubro" className="flex max-w-md flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
            {RUBROS.map((r) => (
              <a key={r.slug} href={RUBRO_PATH(r.slug)} className="hover:text-foreground">
                Menú para {r.nombre}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-4 text-primary" /> Hecho para comercios que quieren crecer
          </div>
        </div>
      </footer>

      <FloatingWhatsApp href={whatsappUrl} />
    </div>
  );
}
