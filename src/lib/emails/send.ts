import "server-only";

/** `content` is base64. */
export type Attachment = { filename: string; content: string; content_type: string };
export type OutgoingEmail = {
  to: string; subject: string; html: string; text: string; attachments?: Attachment[];
  /** Who a reply goes to. Defaults to the sender (hola@), which lands in Correo and reaches both founders. */
  reply_to?: string[];
};

// From two people rather than a brand: Gmail is likelier to file it as a personal email than a promotion.
const FROM = process.env.EMAIL_FROM ?? '"Daniela y Tomás · Sobremesa" <hola@sobremesadinners.com>';

/**
 * Where speakers' calendar RSVPs (Yes / No) go: the organizer of the invitations.
 * It has to receive mail (e.g. hola@ forwarded to both Gmails; see docs/SETUP.md).
 */
export const CALENDAR_ORGANIZER = process.env.CALENDAR_ORGANIZER ?? FROM.match(/<([^>]+)>/)?.[1] ?? FROM;

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY);

const payload = (e: OutgoingEmail) => ({
  from: FROM,
  // Replies go back to hola@ (same domain as the sender, which mail filters trust more),
  // where they're kept in Correo and forwarded to both founders.
  ...(e.reply_to?.length ? { reply_to: e.reply_to } : {}),
  to: [e.to], subject: e.subject, html: e.html, text: e.text,
  ...(e.attachments?.length ? { attachments: e.attachments } : {}),
});

async function post(path: string, key: string, body: unknown) {
  const res = await fetch(`https://api.resend.com${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Resend ${res.status}: ${json.message ?? "error"}`);
  return json;
}

/**
 * Sends through Resend. Replies come back to hola@. Plain emails go up to
 * 100 per call; the batch endpoint takes no attachments, so emails carrying a
 * calendar invitation go one by one, under Resend's rate limit.
 * Returns the provider id of each email, in order.
 */
export async function sendEmails(emails: OutgoingEmail[]): Promise<string[]> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("Falta RESEND_API_KEY: el envío de correos no está configurado.");
  const ids: string[] = [];
  if (emails.some((e) => e.attachments?.length)) {
    for (const [i, e] of emails.entries()) {
      if (i) await new Promise((r) => setTimeout(r, 600));
      ids.push((await post("/emails", key, payload(e))).id);
    }
    return ids;
  }
  for (let i = 0; i < emails.length; i += 100) {
    const body = await post("/emails/batch", key, emails.slice(i, i + 100).map(payload));
    ids.push(...(body.data as { id: string }[]).map((d) => d.id));
  }
  return ids;
}
