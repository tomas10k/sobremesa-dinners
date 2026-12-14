import { requireAdmin } from "@/lib/admin/auth";
import { invalid, readJson } from "@/lib/api";
import { deliver } from "@/lib/emails/deliver";
import { loadEmailData } from "@/lib/emails/load";
import { recipientsFor } from "@/lib/emails/recipients";
import { defaultDraft, type Draft } from "@/lib/emails/render";
import { DECISION_KINDS } from "@/lib/emails/schedule";
import { sendDecisionsSchema } from "@/lib/schemas";

/**
 * Sends the students their decisions at once: "you're in" to the accepted, the waitlist
 * email and "not this time", each to whoever hasn't had theirs yet, with the saved wording.
 */
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const parsed = sendDecisionsSchema.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  const { event_id } = parsed.data;

  try {
    const data = await loadEmailData(auth.db, event_id);
    const event = data.events[0];
    if (!event) return Response.json({ error: "not_found" }, { status: 404 });
    const { data: saved, error } = await auth.db.from("email_drafts").select("*").eq("event_id", event_id);
    if (error) throw new Error(error.message);

    const sent: Record<string, number> = {};
    for (const kind of DECISION_KINDS) {
      const drafts = Object.fromEntries((["es", "en"] as const).map((lang) => {
        const d = saved?.find((x) => x.kind === kind && x.lang === lang);
        return [lang, d ? { subject: d.subject, intro: d.intro, recap: d.recap ?? "", photos: d.photos ?? true } : defaultDraft({ kind, lang })];
      })) as Record<"es" | "en", Draft>;
      const pending = recipientsFor(kind, event, data).filter((r) => r.email && !r.sentAt);
      sent[kind] = await deliver(auth.db, data, event, kind, pending, drafts, auth.email);
    }
    return Response.json({ sent });
  } catch (err) {
    const message = (err as Error).message;
    console.error("admin.decisions", message);
    return Response.json({ error: "server", message }, { status: 500 });
  }
}
