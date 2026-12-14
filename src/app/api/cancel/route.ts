import { invalid, notConfigured, rateLimited, readJson, serverError } from "@/lib/api";
import { cancelSeatSchema } from "@/lib/schemas";
import { cancelSeat, findSeat } from "@/lib/seatActions";
import { serviceClient } from "@/lib/supabase/server";

/** A guest cancels their seat from the link in their calendar invitation. */
export async function POST(req: Request) {
  const parsed = cancelSeatSchema.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  const db = serviceClient();
  if (!db) return notConfigured();
  const limited = await rateLimited(req, db, "cancel");
  if (limited) return limited;

  const seat = await findSeat(db, parsed.data.code);
  if (!seat) return Response.json({ error: "not_found" }, { status: 404 });
  try {
    const done = await cancelSeat(db, seat, "link");
    return done ? Response.json({ ok: true }) : Response.json({ error: "closed" }, { status: 409 });
  } catch (err) {
    return serverError("cancel", (err as Error).message);
  }
}
