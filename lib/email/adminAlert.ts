// Aviso interno por mail a Snappy (no al cliente): cosas que hay que mirar a mano, p. ej. un prorrateo que
// quedó pendiente por un error nuestro. Best-effort: nunca lanza ni frena al que lo llama. SOLO servidor.

import { sendEmail } from '@/lib/email/send';

export const ADMIN_ALERT_EMAIL = 'snappyuno25@gmail.com';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export async function sendAdminAlert(subject: string, lines: string[]): Promise<void> {
  try {
    const text = lines.join('\n');
    const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">${lines.map((l) => `<p style="margin:0 0 8px">${esc(l)}</p>`).join('')}</div>`;
    const r = await sendEmail({ to: ADMIN_ALERT_EMAIL, subject: `[Snappy] ${subject}`, html, text }, { timeoutMs: 4000 });
    if (!r.ok) console.error(`[admin-alert] code=SEND_FAILED ${r.error}`);
  } catch {
    console.error('[admin-alert] code=SEND_ERROR');
  }
}
