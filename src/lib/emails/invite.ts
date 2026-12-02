import "server-only";
import type { EventRow } from "@/lib/admin/types";
import { speakerInvite } from "@/lib/calendar";
import type { Lang } from "@/lib/i18n";
import { SITE_URL } from "@/lib/site";
import { CALENDAR_ORGANIZER, type Attachment } from "./send";
import { WITH_INVITE, type EmailKind } from "./schedule";

/**
 * The calendar invitation a speaker email carries, addressed to `to`. The placeholder
 * holds the date with the city only; the day before, the same event gets the address.
 */
export function inviteFor(
  kind: EmailKind, event: EventRow, who: { code: string; name: string; lang: Lang }, to: string,
): Attachment[] | undefined {
  if (!WITH_INVITE.includes(kind)) return undefined;
  const ics = speakerInvite(
    { number: event.number, starts_at: event.starts_at, city: event.city, venue: kind === "speaker_day" ? event.venue : null,
      venue_notes: kind === "speaker_day" ? event.venue_notes : null },
    who.lang, SITE_URL,
    { code: who.code, attendee: { name: who.name, email: to }, organizer: CALENDAR_ORGANIZER },
  );
  if (!ics) return undefined;
  return [{
    filename: "invite.ics",
    content: Buffer.from(ics, "utf8").toString("base64"),
    content_type: "text/calendar; charset=utf-8; method=REQUEST",
  }];
}
