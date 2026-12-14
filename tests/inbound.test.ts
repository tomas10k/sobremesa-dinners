import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { cancelledInvite, guestInvite, parseCalendarReply } from "@/lib/calendar";
import { renderNotice } from "@/lib/emails/render";

vi.mock("server-only", () => ({}));
const { answeredByGuest, verifyWebhook } = await import("@/lib/inbound");

const SITE = "https://www.sobremesadinners.com";
const dinner = { number: 3, starts_at: "2026-12-11T03:00:00.000Z", city: "sf" as const };
const invite = { code: "0123456789abcdef", attendee: { name: "Ana", email: "ana@example.com" }, organizer: "hola@example.com" };
const unfold = (s: string) => s.replace(/\r\n /g, "");

describe("webhook signatures", () => {
  const secret = `whsec_${Buffer.from("a-test-secret-of-some-length").toString("base64")}`;
  const sign = (id: string, ts: string, body: string) =>
    `v1,${createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(`${id}.${ts}.${body}`).digest("base64")}`;
  const now = 1_765_000_000_000;
  const ts = String(now / 1000);
  const body = '{"type":"email.received","data":{"email_id":"e1"}}';

  it("accepts a correctly signed request", () => {
    expect(verifyWebhook(body, { id: "msg_1", timestamp: ts, signature: `v1,bogus ${sign("msg_1", ts, body)}` }, secret, now)).toBe(true);
  });
  it("rejects a changed body, a wrong secret, an old timestamp or missing headers", () => {
    const signature = sign("msg_1", ts, body);
    expect(verifyWebhook(body.replace("e1", "e2"), { id: "msg_1", timestamp: ts, signature }, secret, now)).toBe(false);
    expect(verifyWebhook(body, { id: "msg_1", timestamp: ts, signature }, "whsec_b3RoZXI=", now)).toBe(false);
    expect(verifyWebhook(body, { id: "msg_1", timestamp: ts, signature }, secret, now + 10 * 60_000)).toBe(false);
    expect(verifyWebhook(body, { id: null, timestamp: ts, signature }, secret, now)).toBe(false);
  });
});

describe("calendar replies", () => {
  const reply = (partstat: string, uid = "sobremesa-3-0123456789abcdef@sobremesadinners.com") => [
    "BEGIN:VCALENDAR", "METHOD:REPLY", "BEGIN:VEVENT", `UID:${uid}`,
    `ATTENDEE;CN=Ana;PARTSTAT=${partstat}:mailto:Ana@Example.com`, "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");

  it("reads who answered which invitation, and what", () => {
    expect(parseCalendarReply(reply("ACCEPTED"))).toEqual({ number: 3, code: "0123456789abcdef", response: "accepted", email: "ana@example.com" });
    expect(parseCalendarReply(reply("DECLINED"))?.response).toBe("declined");
    expect(parseCalendarReply(reply("TENTATIVE"))?.response).toBe("tentative");
  });
  it("reads folded lines, as Google sends them", () => {
    const folded = reply("DECLINED").replace("PARTSTAT=DECLINED", "PARTST\r\n AT=DECLINED");
    expect(parseCalendarReply(folded)?.response).toBe("declined");
  });
  it("ignores invitations that aren't ours, and anything that isn't a reply", () => {
    expect(parseCalendarReply(reply("ACCEPTED", "abc@google.com"))).toBeNull();
    expect(parseCalendarReply(reply("ACCEPTED").replace("METHOD:REPLY", "METHOD:REQUEST"))).toBeNull();
  });
});

describe("whose answer counts", () => {
  it("only the guest's own answer changes their seat", () => {
    expect(answeredByGuest("Ana@Example.com", "ana@example.com", "ana@example.com")).toBe(true);
    expect(answeredByGuest("ana@example.com", null, "Ana@example.com")).toBe(true);
    // a test copy sent to an admin, answered by the admin
    expect(answeredByGuest("ana@example.com", "you@example.com", "you@example.com")).toBe(false);
    expect(answeredByGuest(null, "ana@example.com", "ana@example.com")).toBe(false);
  });
});

describe("invitations from hola@", () => {
  it("carry a link to cancel the seat", () => {
    const ics = unfold(guestInvite(dinner, "es", SITE, invite, new Date("2026-12-01T00:00:00Z"), [])!);
    expect(ics).toContain(`Cancela tu lugar aquí: ${SITE}/cancelar/0123456789abcdef`);
  });
  it("can be taken back out of the calendar, same event", () => {
    const sent = unfold(guestInvite(dinner, "es", SITE, invite, new Date("2026-12-01T00:00:00Z"), [])!);
    const gone = unfold(cancelledInvite(dinner, invite, new Date("2026-12-05T00:00:00Z"))!);
    expect(gone).toContain("METHOD:CANCEL");
    expect(gone).toContain("STATUS:CANCELLED");
    expect(gone.match(/UID:(.+)/)![1]).toBe(sent.match(/UID:(.+)/)![1]);
  });
});

describe("notice emails", () => {
  it("confirms the seat in their language, with WhatsApp chats", () => {
    const { subject, html } = renderNotice("seat_confirmed", "es", "Ana", 3, SITE, [{ name: "Luis", phone: "15550104050" }]);
    expect(subject).toBe("Your seat is confirmed: Sobremesa No. 3");
    expect(html).toContain("Nos vemos en la mesa, Ana.");
    expect(html).toContain("wa.me/15550104050");
  });
  it("confirms a cancellation without WhatsApp buttons", () => {
    const { html } = renderNotice("seat_cancelled", "en", "Ana", 3, SITE, [{ name: "Luis", phone: "15550104050" }]);
    expect(html).toContain("We cancelled your seat at Sobremesa No. 3");
    expect(html).not.toContain("wa.me");
  });
});
