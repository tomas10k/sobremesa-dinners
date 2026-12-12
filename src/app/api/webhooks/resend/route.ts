import { handleInbound, recordDelivery, verifyWebhook } from "@/lib/inbound";
import { serviceClient } from "@/lib/supabase/server";

/**
 * Resend calls this when an email reaches hola@ (email.received) and when one we sent is
 * delivered, clicked or bounces. Only signed requests are accepted (RESEND_WEBHOOK_SECRET).
 */
export async function POST(req: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "not_configured" }, { status: 503 });
  // The signature covers the exact bytes, so read the body as text before parsing it.
  const body = await req.text();
  const ok = verifyWebhook(body, {
    id: req.headers.get("svix-id"),
    timestamp: req.headers.get("svix-timestamp"),
    signature: req.headers.get("svix-signature"),
  }, secret);
  if (!ok) return Response.json({ error: "unauthorized" }, { status: 401 });

  const db = serviceClient();
  if (!db) return Response.json({ error: "not_configured" }, { status: 503 });
  let event: { type?: string; created_at?: string; data?: { email_id?: string } };
  try {
    event = JSON.parse(body);
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  const emailId = event.data?.email_id;
  if (!event.type || !emailId) return Response.json({ ok: true });

  try {
    if (event.type === "email.received") await handleInbound(db, emailId);
    else await recordDelivery(db, event.type, emailId, event.created_at ?? new Date().toISOString());
    return Response.json({ ok: true });
  } catch (err) {
    // A 500 makes Resend retry later; handling the same email twice is safe.
    console.error("webhooks.resend", event.type, (err as Error).message);
    return Response.json({ error: "server" }, { status: 500 });
  }
}
