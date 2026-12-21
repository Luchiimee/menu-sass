"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Si la app está instalada (PWA) y no hay sesión, la home no tiene sentido: va directo al login.
export function StandaloneRedirect() {
  const router = useRouter();
  useEffect(() => {
    const nav = window.navigator as Navigator & { standalone?: boolean };
    const isStandalone = nav.standalone || window.matchMedia("(display-mode: standalone)").matches;
    if (!isStandalone) return;
    const hasSession = document.cookie.includes("sb-") || localStorage.getItem("supabase.auth.token") !== null;
    if (!hasSession) router.replace("/login");
  }, [router]);
  return null;
}
