import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cancelledInvite, guestInvite, type CalendarDinner } from "@/lib/calendar";
import { renderNotice } from "@/lib/emails/render";
import { dueAt } from "@/lib/emails/schedule";
import { CALENDAR_ORGANIZER, emailConfigured, sendEmails, type Attachment } from "@/lib/emails/send";
import { parseLang, type Lang } from "@/lib/i18n";
import { ADMIN_EMAILS, SITE_URL } from "@/lib/site";

/** A guest found by their personal code: a student's seat, or a speaker's place at a dinner. */
export type Seat = {
  type: "student" | "speaker";
  /** The student's id, or the speaker's id (their link is event_id + speaker_id). */
  id: string;
  code: string;
  name: string;
  email: string | null;
  lang: Lang;
  status: string;
  event: CalendarDinner & { id: string; title_es: string };
};

const EVENT = "id, number, title_es, starts_at, city, venue, venue_notes";
const first = (name: string) => name.trim().split(/\s+/)[0] ?? "";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function findSeat(db: SupabaseClient, code: string): Promise<Seat | null> {
  if (!/^[0-9a-f]{16}$/.test(code)) return null;
  const { data: s } = await db.from("students").select(`id, code, name, email, lang, status, events(${EVENT})`).eq("code", code).maybeSingle();
  if (s) {
    return { type: "student", id: s.id, code, name: s.name, email: s.email, lang: parseLang(s.lang), status: s.status, event: s.events as unknown as Seat["event"] };
  }
  const { data: l } = await db.from("event_speakers").select(`code, status, speakers(id, name, email, lang), events(${EVENT})`).eq("code", code).maybeSingle();
  if (!l) return null;
  const sp = l.speakers as unknown as { id: string; name: string; email: string | null; lang: string };
  return { type: "speaker", id: sp.id, code, name: sp.name, email: sp.email, lang: parseLang(sp.lang), status: l.status, event: l.events as unknown as Seat["event"] };
}

const ics = (text: string, method: "REQUEST" | "CANCEL"): Attachment[] => [{
  filename: "invite.ics",
  content: Buffer.from(text, "utf8").toString("base64"),
  content_type: `text/calendar; charset=utf-8; method=${method}`,
}];

/**
 * "Your seat is confirmed", carrying the calendar invitation from hola@ (Yes / No / Maybe,
 * WhatsApp chats, a link to cancel). The address goes in only once the day-before email is due.
 */
export async function sendSeatInvite(seat: Seat, now = new Date()): Promise<void> {
  if (!seat.email || !emailConfigured()) return;
  const addressOut = (dueAt("student_day", seat.event.starts_at)?.getTime() ?? Infinity) <= now.getTime();
  const dinner = { ...seat.event, venue: addressOut ? seat.event.venue : null, venue_notes: addressOut ? seat.event.venue_notes : null };
  const invite = guestInvite(dinner, seat.lang, SITE_URL, { code: seat.code, attendee: { name: seat.name, email: seat.email }, organizer: CALENDAR_ORGANIZER }, now);
  const email = renderNotice("seat_confirmed", seat.lang, first(seat.name), seat.event.number, SITE_URL);
  await sendEmails([{ ...email, to: seat.email, attachments: invite ? ics(invite, "REQUEST") : undefined }]);
}

/** Tells both founders something happened, in one short email. Never throws. */
export async function notifyAdmins(subject: string, lines: string[]): Promise<void> {
  if (!emailConfigured() || !ADMIN_EMAILS.length) return;
  try {
    await sendEmails(ADMIN_EMAILS.map((to) => ({
      to, subject,
      text: `${lines.join("\n")}\n\n${SITE_URL}/admin`,
      html: `<p style="font:16px/1.6 Helvetica,Arial,sans-serif">${lines.map(esc).join("<br>")}</p>` +
        `<p style="font:16px/1.6 Helvetica,Arial,sans-serif"><a href="${SITE_URL}/admin">Abrir el admin</a></p>`,
    })));
  } catch (err) {
    console.error("notifyAdmins", (err as Error).message);
  }
}

/**
 * They can't come anymore: the student's seat becomes "Canceló", the speaker becomes
 * "No puede", and both founders hear about it. From the cancel link (`via: "link"`) we
 * also take the event off their calendar; when they declined in their calendar, it's gone already.
 * Returns false if there was nothing to cancel (already cancelled, or never had a seat).
 */
export async function cancelSeat(db: SupabaseClient, seat: Seat, via: "link" | "calendar"): Promise<boolean> {
  const now = new Date().toISOString();
  if (seat.type === "student") {
    if (!["accepted", "confirmed"].includes(seat.status)) return false;
    const { error } = await db.from("students").update({ status: "cancelled", cancelled_at: now }).eq("id", seat.id);
    if (error) throw new Error(error.message);
  } else {
    if (seat.status === "declined") return false;
    const { error } = await db.from("event_speakers").update({ status: "declined" }).eq("event_id", seat.event.id).eq("speaker_id", seat.id);
    if (error) throw new Error(error.message);
  }

  if (via === "link" && seat.email && emailConfigured()) {
    const cancel = cancelledInvite(seat.event, { code: seat.code, attendee: { name: seat.name, email: seat.email }, organizer: CALENDAR_ORGANIZER });
    const email = renderNotice("seat_cancelled", seat.lang, first(seat.name), seat.event.number, SITE_URL);
    try {
      await sendEmails([{ ...email, to: seat.email, attachments: cancel ? ics(cancel, "CANCEL") : undefined }]);
    } catch (err) {
      console.error("cancelSeat.email", (err as Error).message);
    }
  }

  const who = seat.type === "student" ? "estudiante" : "speaker";
  const how = via === "link" ? "con el link de cancelar" : "rechazó la invitación en su calendario";
  await notifyAdmins(`✗ ${seat.name} canceló: Sobremesa No. ${seat.event.number}`, [
    `${seat.name} (${who}) canceló su lugar en Sobremesa No. ${seat.event.number}: ${seat.event.title_es}.`,
    `Cómo: ${how}.`,
    seat.type === "student" ? "Quedó como “Canceló”. Si quieres, dale el lugar a alguien de la lista de espera." : "Quedó como “No puede” en la cena.",
  ]);
  return true;
}
