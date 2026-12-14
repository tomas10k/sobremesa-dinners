import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseCalendarReply } from "@/lib/calendar";
import { sendEmails, type Attachment } from "@/lib/emails/send";
import { cancelSeat, findSeat } from "@/lib/seatActions";
import { ADMIN_EMAILS } from "@/lib/site";

/**
 * Checks a Resend (Svix) webhook signature: HMAC-SHA256 of "id.timestamp.body" with the
 * base64 secret after "whsec_", compared against every "v1,<sig>" in the header, and
 * only within five minutes of the timestamp so an old request can't be replayed.
 */
export function verifyWebhook(
  body: string, headers: { id: string | null; timestamp: string | null; signature: string | null }, secret: string, now = Date.now(),
): boolean {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature || !secret.startsWith("whsec_")) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(now / 1000 - ts) > 5 * 60) return false;
  const key = Buffer.from(secret.slice("whsec_".length), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  return signature.split(" ").some((part) => {
    const [version, sig] = part.split(",");
    if (version !== "v1" || !sig) return false;
    const given = Buffer.from(sig, "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

async function resend<T>(path: string): Promise<T> {
  const res = await fetch(`https://api.resend.com${path}`, { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Resend ${res.status} ${path}: ${json.message ?? "error"}`);
  return json as T;
}

type Received = {
  id: string; from: string; to: string[]; subject: string | null; html: string | null; text: string | null;
  headers?: Record<string, string>; created_at: string;
};
type ReceivedAttachment = { id: string; filename: string | null; size: number; content_type: string; download_url: string };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const MAX_FORWARD_BYTES = 15 * 1024 * 1024;

/** "Ana López <ana@x.com>" → name and address. */
function splitFrom(value: string): { name: string | null; email: string } {
  const m = value.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].trim() || null, email: m[2].trim().toLowerCase() } : { name: null, email: value.trim().toLowerCase() };
}

/**
 * An email reached hola@: keep it for the admin's inbox, read it if it's a calendar answer
 * to one of our invitations (and cancel the seat when they declined), and forward it to
 * both founders with Reply-To set to the sender. Safe to run twice for the same email.
 */
export async function handleInbound(db: SupabaseClient, emailId: string): Promise<void> {
  const email = await resend<Received>(`/emails/receiving/${encodeURIComponent(emailId)}`);
  const from = splitFrom(email.headers?.from ?? email.from);

  const { data: inserted, error } = await db.from("inbox").insert({
    resend_id: email.id,
    from_email: from.email,
    from_name: from.name,
    to_emails: email.to ?? [],
    subject: email.subject ?? "",
    text_body: email.text,
    html_body: email.html,
  }).select("id").single();
  let row = inserted;
  if (error) {
    if (error.code !== "23505") throw new Error(error.message);
    // Resend retried: finish whatever didn't happen the first time.
    const { data: existing } = await db.from("inbox").select("id, forwarded").eq("resend_id", email.id).single();
    if (!existing || existing.forwarded) return;
    row = existing;
  }
  if (!row) return;

  const { data: attachments } = await resend<{ data: ReceivedAttachment[] }>(`/emails/receiving/${encodeURIComponent(emailId)}/attachments?limit=100`);
  const files: (ReceivedAttachment & { bytes: Buffer })[] = [];
  let total = 0;
  for (const a of attachments ?? []) {
    const isCalendar = /calendar/i.test(a.content_type) || /\.ics$/i.test(a.filename ?? "");
    if (!isCalendar && total + a.size > MAX_FORWARD_BYTES) continue;
    const res = await fetch(a.download_url);
    if (!res.ok) continue;
    const bytes = Buffer.from(await res.arrayBuffer());
    total += bytes.length;
    files.push({ ...a, bytes });
  }

  // ---- a calendar answer to one of our invitations
  for (const f of files.filter((x) => /calendar/i.test(x.content_type) || /\.ics$/i.test(x.filename ?? ""))) {
    const reply = parseCalendarReply(f.bytes.toString("utf8"));
    if (!reply) continue;
    const seat = await findSeat(db, reply.code);
    if (!seat || seat.event.number !== reply.number) continue;
    // A test copy (sent to an admin) or a forwarded invitation answers for someone else: keep
    // it in the inbox as plain mail, but only the guest's own answer changes their seat.
    if (!answeredByGuest(seat.email, reply.email, from.email)) break;
    const at = new Date().toISOString();
    if (seat.type === "student") {
      await db.from("students").update({ invite_response: reply.response, invite_response_at: at }).eq("id", seat.id);
    } else {
      await db.from("event_speakers").update({ invite_response: reply.response, invite_response_at: at })
        .eq("event_id", seat.event.id).eq("speaker_id", seat.id);
    }
    await db.from("inbox").update({ rsvp: reply.response, event_id: seat.event.id }).eq("id", row.id);
    if (reply.response === "declined") await cancelSeat(db, seat, "calendar");
    break;
  }

  // ---- forward to both founders (never our own mail, so nothing loops)
  if (!ADMIN_EMAILS.length || from.email.endsWith("@sobremesadinners.com")) return;
  const header =
    `<p style="font:14px/1.5 Helvetica,Arial,sans-serif;color:#5f6b64;border-bottom:1px solid #dcdcd6;padding-bottom:10px;margin:0 0 16px">` +
    `Llegó a ${esc((email.to ?? []).join(", "))} · De: ${esc(from.name ? `${from.name} <${from.email}>` : from.email)}<br>` +
    `Responde normal: la respuesta le llega a quien escribió.</p>`;
  const body = email.html ?? `<pre style="white-space:pre-wrap;font:15px/1.5 Helvetica,Arial,sans-serif">${esc(email.text ?? "")}</pre>`;
  const forwarded: Attachment[] = files.map((f) => ({
    filename: f.filename ?? "adjunto", content: f.bytes.toString("base64"), content_type: f.content_type,
  }));
  await sendEmails(ADMIN_EMAILS.map((to) => ({
    to,
    subject: `[hola@] ${email.subject ?? "(sin asunto)"}`,
    html: header + body,
    text: `Llegó a ${(email.to ?? []).join(", ")} · De: ${from.email}\n\n${email.text ?? ""}`,
    reply_to: [from.email],
    attachments: forwarded.length ? forwarded : undefined,
  })));
  await db.from("inbox").update({ forwarded: true }).eq("id", row.id);
}

/** True when a calendar answer comes from the guest the invitation was for. */
export function answeredByGuest(guest: string | null, attendee: string | null, sender: string): boolean {
  if (!guest) return false;
  const g = guest.trim().toLowerCase();
  return attendee?.toLowerCase() === g || sender.toLowerCase() === g;
}

/** Delivery news for an email we sent, matched by Resend's id in the email log. */
export async function recordDelivery(db: SupabaseClient, type: string, emailId: string, at: string): Promise<void> {
  const column = type === "email.delivered" ? "delivered_at" : type === "email.clicked" ? "clicked_at" : type === "email.bounced" ? "bounced_at" : null;
  if (!column) return;
  // Keep the first time it happened.
  await db.from("email_log").update({ [column]: at }).eq("provider_id", emailId).is(column, null);
}
