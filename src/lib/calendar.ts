import { dictionaries, type Lang } from "@/lib/i18n";
import { ORGANIZERS, whatsappChat } from "@/lib/site";

/** What a calendar entry needs. The address is only included once we've sent it. */
export type CalendarDinner = {
  number: number;
  starts_at: string | null;
  city: "berkeley" | "sf" | null;
  venue?: string | null;
  /** How to get in; only with the venue. */
  venue_notes?: string | null;
};

const DINNER_MS = 2.5 * 60 * 60 * 1000;
const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");

function where(e: CalendarDinner, lang: Lang): string {
  return [e.venue, e.city ? dictionaries[lang][e.city] : null].filter(Boolean).join(", ");
}

/**
 * What the event says inside: the dinner's page, when the address comes, and a
 * WhatsApp chat with each organizer to cancel or move something. Calendars can't
 * show buttons, so these are links; `html` makes them read "WhatsApp con Tomás".
 */
export function calendarDetails(
  e: CalendarDinner, lang: Lang, site: string, html: boolean, organizers = ORGANIZERS, cancelUrl?: string,
): string {
  const t = dictionaries[lang];
  const a = (href: string, s: string) => (html ? `<a href="${href}">${s}</a>` : `${s}: ${href}`);
  const page = `${site}/cena/${e.number}`;
  const lines = [html ? `${t.calMore} ${a(page, page.replace(/^https?:\/\/(www\.)?/, ""))}` : `${t.calMore} ${page}`];
  if (!e.venue) lines.push(t.calAddressLater);
  else if (e.venue_notes?.trim()) lines.push(e.venue_notes.trim());
  if (organizers.length) {
    lines.push("", t.calCancel, ...organizers.map((o) => a(whatsappChat(o, t.calHello(e.number)), `${t.calChat} ${o.name}`)));
  }
  if (cancelUrl) lines.push("", html ? a(cancelUrl, t.calCancelSeat) : `${t.calCancelSeat}: ${cancelUrl}`);
  return lines.join("\n");
}

/** "Add to Google Calendar" link, or null for a dinner without a date. */
export function googleCalendarUrl(e: CalendarDinner, lang: Lang, site: string, organizers = ORGANIZERS): string | null {
  if (!e.starts_at) return null;
  const start = Date.parse(e.starts_at);
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: `Sobremesa No. ${e.number}`,
    dates: `${stamp(start)}/${stamp(start + DINNER_MS)}`,
    details: calendarDetails(e, lang, site, true, organizers),
    location: where(e, lang),
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

/** iCalendar lines can't pass 75 bytes: longer ones continue on the next line after a space. */
function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const ics = (lines: string[]) => [...lines.map(fold), ""].join("\r\n");

/** An .ics file (Apple Calendar, Outlook) the student adds themselves, or null for a dinner without a date. */
export function icsFile(e: CalendarDinner, lang: Lang, site: string, now = new Date(), organizers = ORGANIZERS): string | null {
  if (!e.starts_at) return null;
  const start = Date.parse(e.starts_at);
  return ics([
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sobremesa Dinners//EN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:sobremesa-${e.number}@sobremesadinners.com`,
    `DTSTAMP:${stamp(now.getTime())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + DINNER_MS)}`,
    `SUMMARY:${icsText(`Sobremesa No. ${e.number}`)}`,
    `LOCATION:${icsText(where(e, lang))}`,
    `URL:${site}/cena/${e.number}`,
    `DESCRIPTION:${icsText(calendarDetails(e, lang, site, false, organizers))}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ]);
}

export type CalendarInvite = {
  /** The guest's personal code for this dinner: one event per guest, updated in place. */
  code: string;
  attendee: { name: string; email: string };
  /** The address RSVPs go to. It has to receive mail. */
  organizer: string;
};

const uidOf = (number: number, code: string) => `sobremesa-${number}-${code}@sobremesadinners.com`;
// Each send must outrank the last one, or calendars ignore the update.
const sequenceAt = (now: Date) => Math.floor((now.getTime() - Date.UTC(2026, 0, 1)) / 60_000);
const cn = (s: string) => s.replace(/[";:,\\]/g, " ").trim();

/**
 * A real invitation (Yes / No / Maybe) from hola@, for a speaker (the placeholder) or a
 * student (when they confirm their seat). The day-before email sends it again, same UID,
 * with the address, so the event in their calendar updates instead of doubling. Inside:
 * WhatsApp chats with the organizers and a link to cancel.
 */
export function guestInvite(
  e: CalendarDinner, lang: Lang, site: string, invite: CalendarInvite, now = new Date(), organizers = ORGANIZERS,
): string | null {
  if (!e.starts_at) return null;
  const start = Date.parse(e.starts_at);
  return ics([
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sobremesa Dinners//EN",
    "METHOD:REQUEST",
    "BEGIN:VEVENT",
    `UID:${uidOf(e.number, invite.code)}`,
    `SEQUENCE:${sequenceAt(now)}`,
    `DTSTAMP:${stamp(now.getTime())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + DINNER_MS)}`,
    `SUMMARY:${icsText(`Sobremesa No. ${e.number}`)}`,
    `LOCATION:${icsText(where(e, lang))}`,
    `URL:${site}/cena/${e.number}`,
    `DESCRIPTION:${icsText(calendarDetails(e, lang, site, false, organizers, `${site}/cancelar/${invite.code}`))}`,
    `ORGANIZER;CN=Sobremesa Dinners:mailto:${invite.organizer}`,
    `ATTENDEE;CN="${cn(invite.attendee.name)}";ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${invite.attendee.email}`,
    "STATUS:CONFIRMED",
    "TRANSP:OPAQUE",
    "END:VEVENT",
    "END:VCALENDAR",
  ]);
}

/** Takes the invitation back out of their calendar (same UID), after they cancel. */
export function cancelledInvite(e: CalendarDinner, invite: CalendarInvite, now = new Date()): string | null {
  if (!e.starts_at) return null;
  const start = Date.parse(e.starts_at);
  return ics([
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sobremesa Dinners//EN",
    "METHOD:CANCEL",
    "BEGIN:VEVENT",
    `UID:${uidOf(e.number, invite.code)}`,
    `SEQUENCE:${sequenceAt(now)}`,
    `DTSTAMP:${stamp(now.getTime())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + DINNER_MS)}`,
    `SUMMARY:${icsText(`Sobremesa No. ${e.number}`)}`,
    `ORGANIZER;CN=Sobremesa Dinners:mailto:${invite.organizer}`,
    `ATTENDEE;CN="${cn(invite.attendee.name)}":mailto:${invite.attendee.email}`,
    "STATUS:CANCELLED",
    "END:VEVENT",
    "END:VCALENDAR",
  ]);
}

export type CalendarReply = { number: number; code: string; response: "accepted" | "declined" | "tentative"; email: string | null };

/**
 * Reads the answer a guest's calendar emails back to hola@ (METHOD:REPLY): which of
 * our invitations (from its UID) and what they said. Null for anything else.
 */
export function parseCalendarReply(text: string): CalendarReply | null {
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  if (!lines.some((l) => /^METHOD:REPLY$/i.test(l.trim()))) return null;
  const uid = lines.find((l) => /^UID[:;]/i.test(l))?.replace(/^UID[^:]*:/i, "").trim() ?? "";
  const m = uid.match(/^sobremesa-(\d+)-([0-9a-f]{16})@sobremesadinners\.com$/i);
  const attendee = lines.find((l) => /^ATTENDEE[;:]/i.test(l) && /PARTSTAT=/i.test(l));
  const part = attendee?.match(/PARTSTAT=([A-Z-]+)/i)?.[1]?.toUpperCase();
  const response = part === "ACCEPTED" ? "accepted" : part === "DECLINED" ? "declined" : part === "TENTATIVE" ? "tentative" : null;
  if (!m || !response) return null;
  return { number: Number(m[1]), code: m[2].toLowerCase(), response, email: attendee?.match(/mailto:([^;\s]+)/i)?.[1]?.toLowerCase() ?? null };
}
