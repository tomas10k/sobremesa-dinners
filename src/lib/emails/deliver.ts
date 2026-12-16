import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EventRow } from "@/lib/admin/types";
import { ADMIN_EMAILS, SITE_URL } from "@/lib/site";
import { inviteFor } from "./invite";
import { emailContext, type EmailData, type Recipient } from "./recipients";
import { renderEmail, type Draft } from "./render";
import { audienceOf, type EmailKind } from "./schedule";
import { sendEmails } from "./send";

/**
 * Sends one of a dinner's emails to these recipients (each in their language, with their
 * calendar invitation when the email carries one), logs it and keeps the wording as the draft.
 * Then both founders get a copy, as the first person got it, with who it went to.
 */
export async function deliver(
  db: SupabaseClient, data: EmailData, event: EventRow, kind: EmailKind,
  chosen: Recipient[], drafts: Record<"es" | "en", Draft>, sentBy: string,
): Promise<number> {
  const to = chosen.filter((r) => r.email);
  if (!to.length) return 0;
  const rendered = to.map((r) => renderEmail(emailContext(kind, event, r, data, SITE_URL), drafts[r.lang]));
  const ids = await sendEmails(to.map((r, i) => ({ ...rendered[i], to: r.email!, attachments: inviteFor(kind, event, r, r.email!) })));
  const by = audienceOf(kind) === "speakers" ? "speaker_id" : "student_id";
  const [log, saved] = await Promise.all([
    db.from("email_log").insert(to.map((r, i) => ({
      event_id: event.id, kind, [by]: r.id, email: r.email, sent_by: sentBy, provider_id: ids[i] ?? null,
    }))),
    db.from("email_drafts").upsert(
      (["es", "en"] as const).map((lang) => ({ event_id: event.id, kind, lang, ...drafts[lang], updated_at: new Date().toISOString() })),
    ),
  ]);
  // The emails are out; a logging failure must not make the admin resend them.
  if (log.error) console.error("email_log.insert", log.error.message);
  if (saved.error) console.error("email_drafts.upsert", saved.error.message);
  try {
    await sendCopy(rendered[0], to.map((r) => r.name), sentBy);
  } catch (err) {
    console.error("deliver.copy", (err as Error).message);
  }
  return to.length;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** "Sent: …" to both founders: who got it and the email itself, with a short note on top. */
async function sendCopy(email: { subject: string; html: string; text: string }, names: string[], sentBy: string) {
  if (!ADMIN_EMAILS.length) return;
  const who = `Enviado por ${sentBy} a ${names.length}: ${names.join(", ")}.`;
  const note =
    `<div style="font:14px/1.5 Helvetica,Arial,sans-serif;color:#5f6b64;background:#f3f1ec;padding:12px 16px;margin:0 0 8px">` +
    `${esc(who)}<br>Así le llegó a ${esc(names[0])} (cada quien lo recibe en su idioma).</div>`;
  const html = email.html.replace(/<body([^>]*)>/, (m) => m + note);
  await sendEmails(ADMIN_EMAILS.map((admin) => ({
    to: admin, subject: `[Enviado] ${email.subject}`, html, text: `${who}\n\n${email.text}`,
  })));
}
