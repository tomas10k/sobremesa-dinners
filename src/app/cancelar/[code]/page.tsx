import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CancelSeat } from "@/components/forms/CancelSeat";
import { findSeat } from "@/lib/seatActions";
import { serviceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Cancelar · Sobremesa Dinners", robots: { index: false, follow: false } };

/** From the "Cancelar mi lugar" link inside the calendar invitation. */
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const db = serviceClient();
  const seat = db ? await findSeat(db, (await params).code) : null;
  if (!seat) notFound();
  const open = seat.type === "student" ? ["accepted", "confirmed"].includes(seat.status) : seat.status !== "declined";
  return <CancelSeat code={seat.code} firstName={seat.name.trim().split(/\s+/)[0]} number={seat.event.number} open={open} />;
}
