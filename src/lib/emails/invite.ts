import "server-only";
import type { EventRow } from "@/lib/admin/types";
import { guestInvite } from "@/lib/calendar";
import type { Lang } from "@/lib/i18n";
import { SITE_URL } from "@/lib/site";
import { CALENDAR_ORGANIZER, type Attachment } from "./send";
import { WITH_INVITE, type EmailKind } from "./schedule";

/**
 * The calendar invitation an email carries, addressed to `to`. The placeholder holds the
 * date with the city only; the day before, the same event gets the address.
 */
export function inviteFor(
  kind: EmailKind, event: EventRow, who: { code: string; name: string; lang: Lang; confirmed?: boolean }, to: string,
): Attachment[] | undefined {
  if (!WITH_INVITE.includes(kind)) return undefined;
  // Students get the invitation when they confirm; until then there's nothing to update.
  if (kind === "student_day" && !who.confirmed) return undefined;
  const day = kind.endsWith("_day");
  const ics = guestInvite(
    { number: event.number, starts_at: event.starts_at, city: event.city, venue: day ? event.venue : null,
      venue_notes: day ? event.venue_notes : null },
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
