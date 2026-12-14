import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EventRow } from "@/lib/admin/types";
import { SITE_URL } from "@/lib/site";
import { inviteFor } from "./invite";
import { emailContext, type EmailData, type Recipient } from "./recipients";
import { renderEmail, type Draft } from "./render";
import { audienceOf, type EmailKind } from "./schedule";
import { sendEmails } from "./send";

/**
 * Sends one of a dinner's emails to these recipients (each in their language, with their
 * calendar invitation when the email carries one), logs it and keeps the wording as the draft.
 */
export async function deliver(
  db: SupabaseClient, data: EmailData, event: EventRow, kind: EmailKind,
  chosen: Recipient[], drafts: Record<"es" | "en", Draft>, sentBy: string,
): Promise<number> {
  const to = chosen.filter((r) => r.email);
  if (!to.length) return 0;
  const ids = await sendEmails(to.map((r) => ({
    ...renderEmail(emailContext(kind, event, r, data, SITE_URL), drafts[r.lang]),
    to: r.email!,
    attachments: inviteFor(kind, event, r, r.email!),
  })));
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
  return to.length;
}
