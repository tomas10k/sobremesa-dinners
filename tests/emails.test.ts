import { describe, expect, it } from "vitest";
import type { EventRow, EventSpeaker, SpeakerRow, StudentRow } from "@/lib/admin/types";
import { dueToday, unpaidStudents } from "@/lib/emails/due";
import { emailContext, recipientsFor, type EmailData } from "@/lib/emails/recipients";
import { defaultDraft, renderEmail } from "@/lib/emails/render";
import { dueAt, emailState } from "@/lib/emails/schedule";

const SITE = "https://sobremesadinners.com";
// No. 1: Tuesday Nov 17, 2026, 7pm in Berkeley (Pacific standard time).
const STARTS = "2026-11-18T03:00:00.000Z";

const event = {
  id: "e1", number: 1, title_es: "Emprender siendo latino", title_en: "Entrepreneurship as a Latino",
  starts_at: STARTS, city: "berkeley", venue: "100 Example Street", status: "upcoming",
  photos: [], quotes: [], price_usd: 18, venmo_handle: "tomas-diez", hear_points: ["How you made the leap"], guiding_questions: [],
} as unknown as EventRow;

const speaker = (id: string, extra: Partial<SpeakerRow> = {}) =>
  ({ id, name: `Speaker ${id}`, email: `${id}@x.com`, role: "CEO", company: `Co ${id}`, bio: null, linkedin_url: null, lang: "en", ...extra }) as SpeakerRow;
const link = (speaker_id: string, status: EventSpeaker["status"] = "confirmed") =>
  ({ event_id: "e1", speaker_id, status, code: `code-${speaker_id}` }) as EventSpeaker;
const student = (id: string, extra: Partial<StudentRow> = {}) =>
  ({
    id, event_id: "e1", name: `Student ${id}`, email: `${id}@berkeley.edu`, year: "1", status: "accepted",
    lang: "es", code: `scode${id}`, paid: false, linkedin_url: `https://linkedin.com/in/${id}`, ...extra,
  }) as StudentRow;

const data = (over: Partial<EmailData> = {}): EmailData => ({
  events: [event],
  speakers: [speaker("a"), speaker("b"), speaker("c", { email: null })],
  eventSpeakers: [link("a"), link("b"), link("c"), link("d", "invited")],
  students: [student("s1"), student("s2", { linkedin_url: null, paid: true }), student("s3", { status: "waitlist" })],
  emailLog: [],
  ...over,
});

describe("dueAt", () => {
  it("puts each email at its moment, in Pacific time", () => {
    expect(dueAt("student_week", STARTS)?.toISOString()).toBe("2026-11-10T17:00:00.000Z"); // Nov 10, 9am
    expect(dueAt("speaker_day", STARTS)?.toISOString()).toBe("2026-11-16T18:00:00.000Z"); // Nov 16, 10am
    expect(dueAt("student_day", STARTS)?.toISOString()).toBe("2026-11-16T18:00:00.000Z"); // Nov 16, 10am
    expect(dueAt("student_after", STARTS)?.toISOString()).toBe("2026-11-18T16:00:00.000Z"); // Nov 18, 8am
  });
  it("keeps 9am a week before when daylight saving changes in between", () => {
    // Nov 3, 2026, 7pm PST; a week earlier is still daylight time (UTC-7).
    expect(dueAt("student_week", "2026-11-04T03:00:00.000Z")?.toISOString()).toBe("2026-10-27T16:00:00.000Z");
  });
  it("has no date for the placeholder (sent by hand), or for dinners without a date", () => {
    expect(dueAt("speaker_hold", STARTS)).toBeNull();
    expect(dueAt("speaker_day", null)).toBeNull();
  });
});

describe("emailState", () => {
  const at = (iso: string) => new Date(iso);
  it("waits, then is due, then done", () => {
    expect(emailState("student_week", STARTS, 3, 0, at("2026-11-09T12:00:00Z"))).toBe("waiting");
    expect(emailState("student_week", STARTS, 3, 1, at("2026-11-10T18:00:00Z"))).toBe("due");
    expect(emailState("student_week", STARTS, 3, 3, at("2026-11-10T18:00:00Z"))).toBe("done");
  });
  it("stops flagging reminders once the dinner started, and thank-yous after two weeks", () => {
    expect(emailState("student_day", STARTS, 2, 0, at("2026-11-18T05:00:00Z"))).toBe("missed");
    expect(emailState("student_after", STARTS, 2, 0, at("2026-11-20T12:00:00Z"))).toBe("due");
    expect(emailState("student_after", STARTS, 2, 0, at("2026-12-10T12:00:00Z"))).toBe("missed");
    expect(emailState("speaker_hold", STARTS, 1, 0, at("2026-11-19T12:00:00Z"))).toBe("missed");
  });
  it("has nothing to do without recipients", () => {
    expect(emailState("speaker_day", STARTS, 0, 0)).toBe("none");
  });
});

describe("recipientsFor", () => {
  it("emails confirmed speakers only, and lists those without an email", () => {
    const r = recipientsFor("speaker_day", event, data());
    expect(r.map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(r.find((x) => x.id === "c")?.email).toBeNull();
  });
  it("emails accepted students, not the waitlist", () => {
    expect(recipientsFor("student_week", event, data()).map((x) => x.id)).toEqual(["s1", "s2"]);
  });
  it("knows who already got it", () => {
    const d = data({ emailLog: [{ event_id: "e1", kind: "student_week", student_id: "s1", sent_at: "2026-11-10T18:00:00Z" }] as EmailData["emailLog"] });
    expect(recipientsFor("student_week", event, d).find((x) => x.id === "s1")?.sentAt).toBe("2026-11-10T18:00:00Z");
    expect(recipientsFor("student_day", event, d).find((x) => x.id === "s1")?.sentAt).toBeNull();
  });
});

describe("emailContext", () => {
  it("leaves the recipient out of their fellow speakers", () => {
    const d = data();
    const ctx = emailContext("speaker_day", event, recipientsFor("speaker_day", event, d)[0], d, SITE);
    expect(ctx.speakers.map((s) => s.name)).toEqual(["Speaker b", "Speaker c"]);
  });
  it("lists accepted students with their LinkedIn, not the waitlist", () => {
    const d = data();
    const ctx = emailContext("speaker_day", event, recipientsFor("speaker_day", event, d)[0], d, SITE);
    expect(ctx.students.find((s) => s.name === "Student s1")?.linkedin_url).toContain("linkedin.com");
    expect(ctx.students.find((s) => s.name === "Student s2")?.linkedin_url).toBeNull();
    expect(ctx.students.some((s) => s.name === "Student s3")).toBe(false);
  });
});

describe("renderEmail", () => {
  const render = (kind: Parameters<typeof recipientsFor>[0], who: string, d = data()) => {
    const r = recipientsFor(kind, event, d).find((x) => x.id === who)!;
    const ctx = emailContext(kind, event, r, d, SITE);
    return renderEmail(ctx, defaultDraft(ctx));
  };

  it("fills the name and number, in the recipient's language", () => {
    const es = render("student_week", "s1");
    expect(es.subject).toBe("You're in: Sobremesa No. 1"); // subjects are always in English
    expect(es.html).toContain("Tienes lugar, Student.");
    expect(render("speaker_day", "a").subject).toBe("Tomorrow: the table is set, Sobremesa No. 1");
  });
  it("asks for payment and confirmation in “you're in”", () => {
    const { html, text } = render("student_week", "s1");
    expect(html).toContain("account.venmo.com/payment-link");
    expect(html).toContain("recipients=tomas-diez");
    expect(text).toContain(`${SITE}/confirmar/scodes1`);
  });
  it("nudges for payment the day before only if unpaid", () => {
    expect(render("student_day", "s1").html).toContain("Todavía no vemos tu pago");
    expect(render("student_day", "s2").html).not.toContain("Todavía no vemos tu pago");
  });
  it("sends the address only the day before", () => {
    expect(render("speaker_hold", "a").html).not.toContain("100 Example Street");
    expect(render("student_week", "s1").html).not.toContain("100 Example Street");
    expect(render("speaker_day", "a").html).toContain("100 Example Street");
    expect(render("student_day", "s1").html).toContain("100 Example Street");
  });
  it("links the feedback form and photos after the dinner", () => {
    const d = data({ events: [{ ...event, photos: ["https://x.supabase.co/p.jpg"] }] });
    const after = { ...event, photos: ["https://x.supabase.co/p.jpg"] };
    const r = recipientsFor("speaker_after", after, d)[0];
    const { html } = renderEmail(emailContext("speaker_after", after, r, d, SITE), defaultDraft({ kind: "speaker_after", lang: "en" }));
    expect(html).toContain(`${SITE}/feedback/code-a`);
    expect(html).toContain("p.jpg");
  });
  it("includes every photo (up to 9), resized by the site", () => {
    const photos = Array.from({ length: 12 }, (_, i) => `https://x.supabase.co/storage/v1/object/public/event-photos/e1/${i}.jpg`);
    const after = { ...event, photos };
    const d = data({ events: [after] });
    const r = recipientsFor("student_after", after, d)[0];
    const { html } = renderEmail(emailContext("student_after", after, r, d, SITE), defaultDraft({ kind: "student_after", lang: "es" }));
    expect(html.match(/<img /g)).toHaveLength(9);
    expect(html).toContain(`${SITE}/_next/image?url=${encodeURIComponent(photos[0])}&amp;w=1200&amp;q=75`);
    expect(html).toContain(encodeURIComponent(photos[8]));
    expect(html).not.toContain(encodeURIComponent(photos[9]));
  });
  it("invites to the WhatsApp community only when it's switched on", () => {
    const withLink = { ...event, whatsapp_url: "https://chat.whatsapp.com/abc" };
    const html = (e: EventRow) => {
      const d = data({ events: [e] });
      const r = recipientsFor("student_after", e, d)[0];
      return renderEmail(emailContext("student_after", e, r, d, SITE), defaultDraft({ kind: "student_after", lang: "es" })).html;
    };
    expect(html({ ...withLink, whatsapp_on: false } as EventRow)).not.toContain("chat.whatsapp.com");
    expect(html({ ...withLink, whatsapp_on: true } as EventRow)).toContain("chat.whatsapp.com/abc");
  });
  it("shows students only the speakers who agreed to appear", () => {
    const d = data({ speakers: [speaker("a", { public_profile: true, bio: "Founder of Co a." }), speaker("b"), speaker("c", { email: null })] });
    const { html } = render("student_week", "s1", d);
    expect(html).toContain("Speaker a");
    expect(html).toContain("Founder of Co a.");
    expect(html).not.toContain("Speaker b");
    expect(render("student_week", "s1").html).not.toContain("Speaker a"); // nobody agreed: no section
  });
  it("asks for Zelle when the dinner has it, instead of Venmo", () => {
    const zelle = { ...event, zelle: "(555) 010-2030" } as EventRow;
    const d = data({ events: [zelle] });
    const r = recipientsFor("student_week", zelle, d)[0];
    const { html, text } = renderEmail(emailContext("student_week", zelle, r, d, SITE), defaultDraft({ kind: "student_week", lang: "en" }));
    expect(html).toContain("(555) 010-2030");
    expect(html).toContain("por Zelle"); // s1 reads Spanish
    expect(html).not.toContain("venmo.com");
    expect(text).toContain("$18 por Zelle");
  });
  it("fills {seats} with how many students have a seat, and says when the address comes", () => {
    const { html } = render("student_week", "s1");
    expect(html).toContain("Solo hay 2 lugares");
    expect(html).toContain("te mandamos la dirección");
  });
  it("escapes what people typed", () => {
    const d = data({ speakers: [speaker("a", { name: "<b>Ana</b>" }), speaker("b", { bio: "R&D <script>" })] });
    const r = recipientsFor("speaker_day", event, d)[0];
    const { html } = renderEmail(emailContext("speaker_day", event, r, d, SITE), defaultDraft({ kind: "speaker_day", lang: "en" }));
    expect(html).not.toContain("<script>");
    expect(html).toContain("R&amp;D &lt;script&gt;");
    expect(html).toContain("&lt;b&gt;Ana&lt;/b&gt;");
  });
});

describe("the new emails", () => {
  const ORGS = [{ name: "Ana", phone: "15550102030" }, { name: "Luis", phone: "15550104050" }];
  const render = (kind: Parameters<typeof recipientsFor>[0], who: string, draft = {}, e: EventRow = event, base = data()) => {
    const d = { ...base, events: [e] };
    const r = recipientsFor(kind, e, d).find((x) => x.id === who)!;
    const ctx = emailContext(kind, e, r, d, SITE);
    return renderEmail(ctx, { ...defaultDraft(ctx), ...draft }, ORGS);
  };

  it("the placeholder has the date, the city and the dinner's page, and nothing about the table", () => {
    const { html, subject } = render("speaker_hold", "a");
    expect(subject).toBe("Save the date: Sobremesa No. 1");
    expect(html).toContain("Berkeley");
    expect(html).toContain(`${SITE}/cena/1`);
    expect(html).not.toContain("How you made the leap");
    expect(html).not.toContain("Student s1");
  });
  it("the day-before speaker email has the address, the other speakers, a link to the students and what they want to hear", () => {
    const { html } = render("speaker_day", "a");
    expect(html).toContain("100 Example Street");
    expect(html).toContain("Speaker b");
    expect(html).not.toContain("Student s1");
    expect(html).toContain(`${SITE}/mesa/code-a`);
    expect(html).toContain("How you made the leap");
  });
  it("gives speakers the guiding questions, with how many students picked each, instead of the topic", () => {
    const e = { ...event, guiding_questions: ["What would you do again?", "What surprised you?"] } as EventRow;
    const d = data({ events: [e], students: [student("s1", { question_vote: 1 }), student("s2", { question_vote: 1 }), student("s4", { question_vote: 0 })] });
    const r = recipientsFor("speaker_day", e, d).find((x) => x.id === "a")!;
    const { html, text } = renderEmail(emailContext("speaker_day", e, r, d, SITE), defaultDraft({ kind: "speaker_day", lang: "en" }));
    expect(html).toContain("Guiding questions");
    expect(html).toContain("2 students picked it");
    expect(html).toContain("1 student picked it");
    expect(text).not.toContain("Topic:");
  });
  it("lets students reach the speakers who said yes, only by the ways they allowed", () => {
    const d = data({
      speakers: [
        speaker("a", { phone: "+1 555 010 2030", contact_whatsapp: true, contact_email: false, linkedin_url: "https://linkedin.com/in/a", contact_linkedin: true }),
        speaker("b"),
        speaker("c", { email: null }),
      ],
    });
    const { html } = render("student_after", "s1", {}, event, d);
    expect(html).toContain("https://wa.me/15550102030");
    expect(html).toContain("https://linkedin.com/in/a");
    expect(html).not.toContain("mailto:a@x.com");
    expect(html).not.toContain("Speaker b");
    expect(render("student_after", "s1").html).not.toContain("wa.me");
  });
  it("puts a WhatsApp chat with each organizer in the emails before the dinner, not after", () => {
    for (const kind of ["speaker_hold", "speaker_day"] as const) {
      const { html } = render(kind, "a");
      expect(html).toContain("https://wa.me/15550102030?text=");
      expect(html).toContain("WhatsApp Luis");
    }
    expect(render("student_day", "s1").html).toContain("WhatsApp con Ana");
    expect(render("student_after", "s1").html).not.toContain("wa.me");
  });
  it("adds the recap to a thank-you only when there is one", () => {
    expect(render("speaker_after", "a", { recap: "We talked about {topic}." }).html).toContain("We talked about Entrepreneurship as a Latino.");
    expect(render("speaker_after", "a", { recap: "  " }).html).not.toContain("What we took away");
  });
  it("links the address itself to Google Maps, with the notes on how to get in under it", () => {
    const e = { ...event, venue_notes: "Ring the bell & go up" } as EventRow;
    const { html, text } = render("student_day", "s1", {}, e);
    expect(html).toContain('href="https://www.google.com/maps/search/?api=1&amp;query=100%20Example%20Street%2C%20Berkeley"');
    expect(html).toContain(">100 Example Street, Berkeley</a>");
    expect(html).toContain("Ring the bell &amp; go up");
    expect(html).not.toContain("Abrir en Maps");
    expect(text).toContain("Ring the bell & go up");
    expect(render("student_day", "s1").html).not.toContain("Ring the bell");
  });
  it("links a pasted Maps link instead of printing it", () => {
    const { html } = render("speaker_day", "a", {}, { ...event, venue: "https://share.google/abc123" } as EventRow);
    expect(html).toContain('href="https://share.google/abc123"');
    expect(html).toContain(">See the location on Google Maps, Berkeley</a>");
  });
  it("doesn't repeat the city when the address already has it", () => {
    const { html } = render("speaker_day", "a", {}, { ...event, venue: "100 Example Street, Berkeley, CA" } as EventRow);
    expect(html).toContain(">100 Example Street, Berkeley, CA</a>");
  });
  it("tells students the day before who's coming, with their bio", () => {
    const e = event;
    const d = data({ speakers: [speaker("a", { public_profile: true, bio: "Founder of Co a." }), speaker("b"), speaker("c", { email: null })] });
    const r = recipientsFor("student_day", e, d)[0];
    const { html } = renderEmail(emailContext("student_day", e, r, d, SITE), defaultDraft({ kind: "student_day", lang: "es" }), ORGS);
    expect(html).toContain("Founder of Co a.");
    expect(html).not.toContain("Speaker b");
  });
  it("puts the payment reminder first the day before, with whose Zelle it is", () => {
    const e = { ...event, zelle: "(555) 010-2030", zelle_name: "Ana Pérez López" } as EventRow;
    const { html, text } = render("student_day", "s1", {}, e);
    expect(html.indexOf("Todavía no vemos tu pago")).toBeLessThan(html.indexOf("Cuándo"));
    expect(html).toContain("A nombre de Ana Pérez López");
    expect(text).toContain("(555) 010-2030 (A nombre de Ana Pérez López)");
    const week = render("student_week", "s1", {}, e).html;
    expect(week.indexOf("Cuándo")).toBeLessThan(week.indexOf("Aparta tu lugar"));
    expect(render("student_day", "s2", {}, e).html).not.toContain("Todavía no vemos tu pago"); // s2 paid
  });
  it("leaves the photos out when asked to", () => {
    const withPhotos = { ...event, photos: ["https://x.supabase.co/p.jpg"] } as EventRow;
    expect(render("student_after", "s1", {}, withPhotos).html).toContain("p.jpg");
    expect(render("student_after", "s1", { photos: false }, withPhotos).html).not.toContain("p.jpg");
  });
});

describe("reminders to the admins", () => {
  it("flags students unpaid 48 hours after “you're in”", () => {
    const d = data({ emailLog: [
      { event_id: "e1", kind: "student_week", student_id: "s1", sent_at: "2026-11-10T18:00:00Z" },
      { event_id: "e1", kind: "student_week", student_id: "s2", sent_at: "2026-11-10T18:00:00Z" },
    ] as EmailData["emailLog"] });
    expect(unpaidStudents(event, d, new Date("2026-11-12T12:00:00Z"))).toEqual([]);
    expect(unpaidStudents(event, d, new Date("2026-11-12T19:00:00Z")).map((s) => s.id)).toEqual(["s1"]);
  });
  it("lists what's due today across dinners", () => {
    const { emails } = dueToday(data(), new Date("2026-11-10T18:00:00Z"));
    // The placeholder goes out by hand, so the reminder leaves it out.
    expect(emails.map((e) => e.kind)).toEqual(["student_week", "student_waitlist"]);
    expect(dueToday(data(), new Date("2026-11-16T19:00:00Z")).emails.map((e) => e.kind).sort()).toEqual(["speaker_day", "student_day", "student_waitlist", "student_week"]);
  });
});

describe("students' decisions", () => {
  it("waitlist and not-this-time are short: no address, payment or WhatsApp buttons", async () => {
    const { renderEmail, defaultDraft } = await import("@/lib/emails/render");
    const { EMAIL_COPY } = await import("@/lib/emails/copy");
    const event = {
      number: 4, title_es: "Tema", title_en: "Topic", starts_at: "2026-12-11T03:00:00.000Z", city: "sf" as const,
      venue: "100 Example Street", venue_notes: null, hear_points: [], guiding_questions: [], photos: [], price_usd: 40, venmo_handle: null,
      zelle: "you@example.com", zelle_name: "Example Name", whatsapp_on: false, whatsapp_url: null,
    };
    const organizers = [{ name: "Ana", phone: "+10000000000" }];
    for (const kind of ["student_waitlist", "student_no"] as const) {
      for (const lang of ["es", "en"] as const) {
        const ctx = { site: "https://www.sobremesadinners.com", kind, lang, firstName: "Ana", code: "0123456789abcdef", paid: false, event, speakers: [], students: [] };
        const out = renderEmail(ctx, defaultDraft({ kind, lang }), organizers);
        expect(out.subject).toContain("Sobremesa No. 4");
        expect(out.html).toContain(EMAIL_COPY[lang][kind].eyebrow);
        expect(out.html).not.toContain("100 Example Street");
        expect(out.html).not.toContain("you@example.com");
        expect(out.html).not.toContain("wa.me");
      }
    }
  });
  it("go out with “you're in”", async () => {
    const { DECISION_KINDS, dueAt } = await import("@/lib/emails/schedule");
    const at = "2026-12-11T03:00:00.000Z";
    expect(DECISION_KINDS.map((k) => dueAt(k, at)?.toISOString())).toEqual(Array(3).fill(dueAt("student_week", at)!.toISOString()));
  });
});
