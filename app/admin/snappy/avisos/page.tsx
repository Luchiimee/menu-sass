"use client";

// SuperAdmin → Avisos: mandar una notificación de Snappy a los dueños que tienen la app Android
// (ej: "Se viene el feriado: armá un cupón"). Llega por el canal "Novedades y consejos", no por el de pedidos.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Send } from "lucide-react";
import { toast } from "sonner";
import { createBrowserClient } from "@supabase/ssr";
import { useKeepSession, fetchKeepingSession } from "@/lib/keepSession";

const supabase = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);

const AUDIENCES = [
  { id: "all", label: "Todos" },
  { id: "trialing", label: "En prueba" },
  { id: "light", label: "Light" },
  { id: "go", label: "Go" },
  { id: "plus", label: "Plus" },
] as const;

const SCREENS = [
  { id: "", label: "Inicio de la app" },
  { id: "cupones", label: "Cupones de descuento" },
  { id: "pagos", label: "Pagos y delivery" },
  { id: "personalizar", label: "Personalizar" },
  { id: "productos", label: "Catálogo" },
  { id: "reservas", label: "Reservas" },
  { id: "plan", label: "Mi plan" },
] as const;

const labelOf = (list: readonly { id: string; label: string }[], id: string | null) =>
  list.find((x) => x.id === (id ?? ""))?.label ?? id ?? "—";

type Announcement = {
  id: string; title: string; body: string; audience: string; screen: string | null; image_url: string | null;
  restaurants: number; devices: number; delivered: number; created_at: string;
};

export default function AvisosPage() {
  useKeepSession(supabase);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<string>("all");
  const [screen, setScreen] = useState<string>("");
  const [image, setImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  useEffect(() => {
    if (!image) { setImagePreview(null); return; }
    const url = URL.createObjectURL(image);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  function pickImage(f: File | null) {
    if (!f) { setImage(null); return; }
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) { toast.error("La imagen tiene que ser JPG, PNG o WEBP"); return; }
    if (f.size > 1024 * 1024) { toast.error("La imagen pesa más de 1 MB"); return; }
    setImage(f);
  }
  const [preview, setPreview] = useState<{ restaurants: number; devices: number } | null>(null);
  const [history, setHistory] = useState<Announcement[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);

  const load = useCallback(async (aud: string) => {
    try {
      const res = await fetchKeepingSession(supabase, `/api/admin/announcements?audience=${aud}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "error");
      setPreview(json.preview);
      setHistory(json.history);
    } catch {
      setPreview(null);
      toast.error("No se pudieron cargar los avisos");
    }
  }, []);

  useEffect(() => { void load(audience); }, [audience, load]);

  const canSend = title.trim().length > 0 && title.length <= 65 && body.trim().length > 0 && body.length <= 240 && (preview?.devices ?? 0) > 0;

  async function send() {
    setSending(true);
    try {
      const fd = new FormData();
      fd.set("title", title.trim());
      fd.set("body", body.trim());
      fd.set("audience", audience);
      if (screen) fd.set("screen", screen);
      if (image) fd.set("image", image);
      const res = await fetchKeepingSession(supabase, "/api/admin/announcements", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "No se pudo mandar");
      toast.success(`Enviado a ${json.restaurants} local${json.restaurants === 1 ? "" : "es"} (${json.delivered}/${json.devices} celulares)`);
      setTitle(""); setBody(""); setScreen(""); setImage(null); setConfirming(false);
      void load(audience);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="p-4 lg:p-6 max-w-3xl mx-auto min-h-screen bg-gray-50/50 font-sans text-left">
      <div className="flex items-center gap-3 mb-6">
        <Link href="/admin/snappy" className="p-2 bg-white rounded-xl border shadow-sm hover:bg-gray-50"><ArrowLeft size={18} /></Link>
        <div>
          <h1 className="text-xl font-black italic tracking-tighter text-gray-900 leading-none">AVISOS A DUEÑOS</h1>
          <p className="text-[10px] text-gray-400 font-bold mt-1">Notificación en la app Android, canal “Novedades y consejos”</p>
        </div>
      </div>

      <div className="bg-white rounded-3xl border shadow-sm p-5 space-y-4">
        <div>
          <label className="text-[11px] font-black uppercase text-gray-500">Título</label>
          <input value={title} maxLength={65} onChange={(e) => setTitle(e.target.value)} placeholder="Se viene el feriado 🎉"
            className="mt-1 w-full rounded-2xl border border-gray-200 p-3 text-sm outline-none focus:border-gray-400" />
          <p className="text-[10px] text-gray-400 text-right mt-1">{title.length}/65</p>
        </div>
        <div>
          <label className="text-[11px] font-black uppercase text-gray-500">Mensaje</label>
          <textarea value={body} maxLength={240} rows={3} onChange={(e) => setBody(e.target.value)}
            placeholder="Armá un cupón de descuento y compartilo en tus redes: es la mejor semana para sumar pedidos."
            className="mt-1 w-full rounded-2xl border border-gray-200 p-3 text-sm outline-none focus:border-gray-400 resize-none" />
          <p className="text-[10px] text-gray-400 text-right mt-1">{body.length}/240</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-[11px] font-black uppercase text-gray-500">A quién</label>
            <div className="mt-1 flex flex-wrap gap-2">
              {AUDIENCES.map((a) => (
                <button key={a.id} type="button" onClick={() => { setAudience(a.id); setConfirming(false); }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border ${audience === a.id ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-600 border-gray-200"}`}>
                  {a.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="text-[11px] font-black uppercase text-gray-500">Al tocarla abre</label>
            <select value={screen} onChange={(e) => setScreen(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-gray-200 p-2.5 text-sm bg-white outline-none">
              {SCREENS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className="text-[11px] font-black uppercase text-gray-500">Imagen (opcional)</label>
          <p className="text-[10px] text-gray-400">Se ve al desplegar la notificación. Ideal horizontal 2:1 (ej. 1000×500), JPG/PNG/WEBP, hasta 1 MB.</p>
          {image ? (
            <div className="mt-2 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {imagePreview && <img src={imagePreview} alt="" className="h-16 w-32 rounded-xl object-cover border" />}
              <button type="button" onClick={() => setImage(null)} className="rounded-2xl border px-3 py-1.5 text-xs font-bold">Quitar</button>
            </div>
          ) : (
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => pickImage(e.target.files?.[0] ?? null)}
              className="mt-2 block text-xs file:mr-3 file:rounded-xl file:border-0 file:bg-gray-900 file:px-3 file:py-2 file:text-xs file:font-bold file:text-white" />
          )}
        </div>

        {/* Vista previa aproximada de cómo se ve en el celular (Android): logo de Snappy a la derecha */}
        <div className="rounded-2xl bg-gray-100 p-3">
          <div className="rounded-xl bg-white shadow-sm p-3 flex gap-3">
            <div className="h-6 w-6 rounded-full bg-[#1BB179] text-white flex items-center justify-center text-[11px] font-black shrink-0">⚡</div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] text-[#1BB179] font-bold">Snappy · Novedades y consejos</p>
              <p className="text-sm font-bold text-gray-900 truncate">{title || "Título del aviso"}</p>
              <p className="text-xs text-gray-600 whitespace-pre-line">{body || "Mensaje del aviso"}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {imagePreview && <img src={imagePreview} alt="" className="mt-2 w-full aspect-[2/1] rounded-lg object-cover" />}
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon-192.png" alt="" className="h-10 w-10 rounded-full shrink-0" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-xs text-gray-500">
            {preview ? <>Le llega a <b>{preview.restaurants}</b> local{preview.restaurants === 1 ? "" : "es"} ({preview.devices} celular{preview.devices === 1 ? "" : "es"} con la app)</> : "Calculando…"}
          </p>
          {!confirming ? (
            <button type="button" disabled={!canSend} onClick={() => setConfirming(true)}
              className="flex items-center gap-2 rounded-2xl bg-gray-900 text-white px-5 py-2.5 text-xs font-black uppercase disabled:opacity-40">
              <Send size={14} /> Enviar
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-gray-700">¿Mandar ahora? No se puede deshacer.</span>
              <button type="button" onClick={() => setConfirming(false)} className="rounded-2xl border px-4 py-2 text-xs font-bold">Cancelar</button>
              <button type="button" disabled={sending} onClick={send}
                className="rounded-2xl bg-gray-900 text-white px-4 py-2 text-xs font-black uppercase disabled:opacity-40">
                {sending ? "Enviando…" : "Sí, enviar"}
              </button>
            </div>
          )}
        </div>
      </div>

      <h2 className="mt-8 mb-3 text-[11px] font-black uppercase text-gray-500">Enviados</h2>
      {history.length === 0 ? (
        <p className="text-xs text-gray-400">Todavía no se mandó ningún aviso.</p>
      ) : (
        <div className="space-y-2">
          {history.map((h) => (
            <div key={h.id} className="bg-white rounded-2xl border p-4">
              <div className="flex justify-between gap-3">
                <p className="text-sm font-bold text-gray-900">{h.title}</p>
                <p className="text-[10px] text-gray-400 shrink-0">{new Date(h.created_at).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })}</p>
              </div>
              <p className="text-xs text-gray-600 mt-1">{h.body}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {h.image_url && <img src={h.image_url} alt="" className="mt-2 h-16 w-32 rounded-lg object-cover border" />}
              <p className="text-[10px] text-gray-400 mt-2">
                {labelOf(AUDIENCES, h.audience)} · abre {labelOf(SCREENS, h.screen)} · {h.restaurants} locales · {h.delivered}/{h.devices} celulares
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
