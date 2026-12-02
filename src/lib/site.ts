/** The public address in links we send out (the bare domain redirects to www). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.sobremesadinners.com").replace(/\/$/, "");

const list = (value: string | undefined) =>
  (value ?? "").split(",").map((e) => e.trim()).filter(Boolean);

/** Who gets the morning reminder and the guests' replies. Server only; set in Vercel, not in code. */
export const ADMIN_EMAILS = list(process.env.ADMIN_EMAILS);

/** The addresses shown in the site's footer. Public; set in Vercel, not in code. */
export const CONTACT_EMAILS = list(process.env.NEXT_PUBLIC_CONTACT_EMAILS);

export type Organizer = { name: string; phone: string };

/** "Name:+52 55 …" pairs → the organizers guests can message on WhatsApp. */
export function parseOrganizers(value: string | undefined): Organizer[] {
  return list(value).flatMap((pair) => {
    const i = pair.indexOf(":");
    const name = pair.slice(0, i).trim();
    const phone = pair.slice(i + 1).replace(/\D/g, "");
    return i > 0 && name && phone.length >= 8 ? [{ name, phone }] : [];
  });
}

/**
 * Who guests write to on WhatsApp to cancel or move something. Public (the numbers
 * end up in the links we send), but set in Vercel, not in code: the repo is public.
 * Format: NEXT_PUBLIC_ORGANIZER_WHATSAPP="Tomás:+1 555 010 2030,Daniela:+1 555 010 4050"
 */
export const ORGANIZERS = parseOrganizers(process.env.NEXT_PUBLIC_ORGANIZER_WHATSAPP);

/** A link that opens a WhatsApp chat with them, with a first message already typed. */
export const whatsappChat = (o: Organizer, text: string) => `https://wa.me/${o.phone}?text=${encodeURIComponent(text)}`;
