import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TableStudents, type TableStudent } from "@/components/forms/TableStudents";
import { serviceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "La mesa · Sobremesa Dinners", robots: { index: false, follow: false } };

/**
 * From "Ver a los estudiantes" in a speaker's day-before email: who's at the table,
 * what they study, which guiding question they picked and what they'd like to ask.
 * Only reachable with that speaker's private code.
 */
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code;
  const db = serviceClient();
  if (!db || !/^[0-9a-f]{16}$/.test(code)) notFound();
  const { data: seat } = await db
    .from("event_speakers")
    .select("status, events(id, number, title_es, title_en, guiding_questions)")
    .eq("code", code)
    .maybeSingle();
  if (!seat || seat.status !== "confirmed") notFound();
  const event = seat.events as unknown as { id: string; number: number; title_es: string; title_en: string; guiding_questions: string[] | null };
  const { data: students } = await db
    .from("students")
    .select("name, university, program, year, linkedin_url, question_vote, question")
    .eq("event_id", event.id)
    .in("status", ["accepted", "confirmed", "attended"])
    .order("name");
  return (
    <TableStudents
      number={event.number}
      title={{ es: event.title_es, en: event.title_en }}
      questions={event.guiding_questions ?? []}
      students={(students ?? []) as TableStudent[]}
    />
  );
}
