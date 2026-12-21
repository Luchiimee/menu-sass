import type { Metadata } from "next";
import { Manrope, Sora } from "next/font/google";

import "./landing.css";
import { LandingV2 } from "@/components/landing/LandingV2";
import { StandaloneRedirect } from "@/components/landing/standalone-redirect";
import { HERO, getShowcaseMenus } from "@/lib/landingShowcase";

const manrope = Manrope({ subsets: ["latin"], variable: "--lp-font-sans", display: "swap" });
const sora = Sora({ subsets: ["latin"], weight: ["600", "700"], variable: "--lp-font-display", display: "swap" });

// Los ejemplos salen de menús reales: se regeneran cada hora.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Snappy | Menú digital con QR, pedidos y reservas",
  description:
    "Creá tu menú digital, recibí pedidos y reservas, cobrá con Mercado Pago y gestioná tu comercio desde un solo lugar. Probá Snappy gratis por 14 días.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "Snappy | Tu negocio, listo para recibir pedidos",
    description:
      "Menú digital con QR, pedidos, reservas y pagos para gastronomía, kioscos, dietéticas y más. Sin tarjeta para empezar.",
    type: "website",
    images: [{ url: "/icon-512-white.png", width: 512, height: 512, alt: "Snappy" }],
  },
};

export default async function HomePage() {
  const [menus, heroMenus] = await Promise.all([getShowcaseMenus(), getShowcaseMenus(HERO)]);
  return (
    <div className={`${manrope.variable} ${sora.variable}`}>
      <StandaloneRedirect />
      <LandingV2 menus={menus} heroMenus={heroMenus} />
    </div>
  );
}
