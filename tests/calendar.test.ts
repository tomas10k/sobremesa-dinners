import { describe, expect, it } from "vitest";
import { googleCalendarUrl, icsFile, speakerInvite } from "@/lib/calendar";
import { parseOrganizers } from "@/lib/site";

const SITE = "https://www.sobremesadinners.com";
const dinner = { number: 2, starts_at: "2026-12-04T03:00:00.000Z", city: "sf" as const };
const ORGS = parseOrganizers("Ana:+1 (555) 010-2030, Luis:+1 555 010 4050");
const unfold = (ics: string) => ics.replace(/\r\n /g, "");

describe("calendar", () => {
  it("builds a Google Calendar link for 2.5 hours, without the address", () => {
    const url = new URL(googleCalendarUrl(dinner, "en", SITE)!);
    expect(url.searchParams.get("text")).toBe("Sobremesa No. 2");
    expect(url.searchParams.get("dates")).toBe("20261204T030000Z/20261204T053000Z");
    expect(url.searchParams.get("location")).toBe("San Francisco");
  });
  it("builds an .ics file that Apple Calendar and Outlook accept", () => {
    const ics = icsFile(dinner, "es", SITE, new Date("2026-11-27T00:00:00Z"))!;
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART:20261204T030000Z");
    expect(ics).toContain("UID:sobremesa-2@sobremesadinners.com");
    expect(ics).toContain(`URL:${SITE}/cena/2`);
  });
  it("has nothing for a dinner without a date", () => {
    expect(googleCalendarUrl({ ...dinner, starts_at: null }, "es", SITE)).toBeNull();
    expect(icsFile({ ...dinner, starts_at: null }, "es", SITE)).toBeNull();
  });

  it("tells students how to reach the organizers on WhatsApp, inside the event", () => {
    const details = new URL(googleCalendarUrl(dinner, "es", SITE, ORGS)!).searchParams.get("details")!;
    expect(details).toContain('<a href="https://wa.me/15550102030?text=');
    expect(details).toContain("WhatsApp con Luis</a>");
    expect(details).toContain("dirección un día antes");
    const ics = unfold(icsFile(dinner, "en", SITE, new Date("2026-11-27T00:00:00Z"), ORGS)!);
    expect(ics).toContain("WhatsApp Ana: https://wa.me/15550102030?text=");
  });
  it("keeps every .ics line within 75 bytes", () => {
    const ics = icsFile(dinner, "es", SITE, new Date(), ORGS)!;
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});

describe("speaker invitations", () => {
  const invite = { code: "abc123", attendee: { name: "Ana, López", email: "ana@example.com" }, organizer: "hola@example.com" };
  const first = unfold(speakerInvite(dinner, "en", SITE, invite, new Date("2026-11-20T00:00:00Z"), ORGS)!);
  const update = unfold(speakerInvite({ ...dinner, venue: "100 Example Street" }, "en", SITE, invite, new Date("2026-12-02T18:00:00Z"), ORGS)!);

  it("is a real invitation the speaker can answer", () => {
    expect(first).toContain("METHOD:REQUEST");
    expect(first).toContain("ORGANIZER;CN=Sobremesa Dinners:mailto:hola@example.com");
    expect(first).toContain('ATTENDEE;CN="Ana  López";ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:ana@example.com');
    expect(first).toContain("WhatsApp Luis: https://wa.me/15550104050");
  });
  it("holds the city first, then updates the same event with the address", () => {
    expect(first).toContain("LOCATION:San Francisco");
    expect(first).not.toContain("100 Example Street");
    expect(update).toContain("LOCATION:100 Example Street\\, San Francisco");
    const uid = (s: string) => s.match(/UID:(.+)/)![1];
    const seq = (s: string) => Number(s.match(/SEQUENCE:(\d+)/)![1]);
    expect(uid(update)).toBe(uid(first));
    expect(seq(update)).toBeGreaterThan(seq(first));
  });
});

describe("parseOrganizers", () => {
  it("keeps the digits of each number and skips malformed entries", () => {
    expect(ORGS).toEqual([{ name: "Ana", phone: "15550102030" }, { name: "Luis", phone: "15550104050" }]);
    expect(parseOrganizers("nobody, :+1 555, Ana:12")).toEqual([]);
  });
});
