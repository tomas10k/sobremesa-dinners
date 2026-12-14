import type { AdminData, EventRow, StudentRow } from "@/lib/admin/types";
import { parseLang, type Lang } from "@/lib/i18n";
import { audienceOf, type EmailKind } from "./schedule";

/** What the emails need from the database; the admin page and the cron both load it. */
export type EmailData = Pick<AdminData, "events" | "speakers" | "students" | "eventSpeakers" | "emailLog">;

const STUDENTS_FOR: Partial<Record<EmailKind, StudentRow["status"][]>> = {
  student_week: ["accepted", "confirmed"],
  student_waitlist: ["waitlist"],
  student_no: ["rejected"],
  student_day: ["accepted", "confirmed"],
  student_after: ["accepted", "confirmed", "attended"],
};

export type Recipient = {
  id: string;
  name: string;
  /** Null for speakers added by hand without one: they're listed but can't be emailed. */
  email: string | null;
  lang: Lang;
  code: string;
  paid: boolean;
  /** When they last got this email for this dinner. */
  sentAt: string | null;
  /** What Resend told us about it since: arrived, a link clicked, or bounced. */
  delivery?: "delivered" | "clicked" | "bounced" | null;
  /** Students: they confirmed their seat (so they have our calendar invitation). */
  confirmed?: boolean;
};

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

/** Who should get this email for this dinner: confirmed speakers, or the students with that decision. */
export function recipientsFor(kind: EmailKind, event: EventRow, data: EmailData): Recipient[] {
  const logOf = (by: "speaker_id" | "student_id", id: string) =>
    data.emailLog.find((l) => l.event_id === event.id && l.kind === kind && l[by] === id);
  const sentAt = (by: "speaker_id" | "student_id", id: string) => logOf(by, id)?.sent_at ?? null;
  const delivery = (by: "speaker_id" | "student_id", id: string) => {
    const l = logOf(by, id);
    return l?.bounced_at ? "bounced" : l?.clicked_at ? "clicked" : l?.delivered_at ? "delivered" : null;
  };

  if (audienceOf(kind) === "speakers") {
    return data.eventSpeakers
      .filter((l) => l.event_id === event.id && l.status === "confirmed")
      .flatMap((l) => {
        const s = data.speakers.find((x) => x.id === l.speaker_id);
        return s
          ? [{ id: s.id, name: s.name, email: s.email, lang: parseLang(s.lang), code: l.code, paid: true, sentAt: sentAt("speaker_id", s.id), delivery: delivery("speaker_id", s.id) }]
          : [];
      });
  }
  const statuses = STUDENTS_FOR[kind] ?? [];
  return data.students
    .filter((s) => s.event_id === event.id && statuses.includes(s.status))
    .map((s) => ({
      id: s.id, name: s.name, email: s.email, lang: parseLang(s.lang), code: s.code, paid: s.paid,
      sentAt: sentAt("student_id", s.id), delivery: delivery("student_id", s.id), confirmed: s.status === "confirmed",
    }));
}

export type EmailContext = {
  site: string;
  kind: EmailKind;
  lang: Lang;
  firstName: string;
  code: string;
  paid: boolean;
  event: Pick<
    EventRow,
    | "number" | "title_es" | "title_en" | "starts_at" | "city" | "venue" | "venue_notes" | "hear_points" | "guiding_questions" | "photos"
    | "price_usd" | "venmo_handle" | "zelle" | "zelle_name" | "whatsapp_on" | "whatsapp_url"
  >;
  /** Confirmed speakers, without the recipient. `shown`: they agreed to appear publicly. `contact`: how students may reach them after. */
  speakers: {
    name: string; role: string; company: string; bio: string | null; linkedin_url: string | null; shown: boolean;
    contact: { whatsapp: string | null; email: string | null; linkedin: string | null };
  }[];
  /** Accepted students, with their LinkedIn when they gave one, and the guiding question they voted for. */
  students: { name: string; year: string; linkedin_url: string | null; vote: number | null }[];
};

export function emailContext(
  kind: EmailKind, event: EventRow, recipient: Recipient, data: EmailData, site: string,
): EmailContext {
  const speakers = data.eventSpeakers
    .filter((l) => l.event_id === event.id && l.status === "confirmed" && l.speaker_id !== recipient.id)
    .flatMap((l) => data.speakers.filter((s) => s.id === l.speaker_id))
    .map((s) => ({
      name: s.name, role: s.role, company: s.company, bio: s.bio, linkedin_url: s.linkedin_url, shown: s.public_profile,
      contact: {
        whatsapp: s.contact_whatsapp && s.phone?.trim() ? s.phone.trim() : null,
        email: s.contact_email && s.email ? s.email : null,
        linkedin: s.contact_linkedin && s.linkedin_url ? s.linkedin_url : null,
      },
    }));
  const students = data.students
    .filter((s) => s.event_id === event.id && ["accepted", "confirmed", "attended"].includes(s.status))
    .sort((a, b) => a.name.localeCompare(b.name, "es"))
    .map((s) => ({ name: s.name, year: s.year, linkedin_url: s.linkedin_url, vote: s.question_vote }));
  return {
    site, kind, lang: recipient.lang, firstName: firstName(recipient.name), code: recipient.code, paid: recipient.paid,
    event, speakers, students,
  };
}
