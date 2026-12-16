"use client";

import { useLang } from "../LangProvider";
import { FormPage } from "./kit";

export type TableStudent = {
  name: string; university: string; program: string; year: "1" | "2";
  linkedin_url: string | null; question_vote: number | null; question: string | null;
};

/** The students at a speaker's table, for the speaker only (see /mesa/[code]). */
export function TableStudents({ number, title, questions, students }: {
  number: number; title: { es: string; en: string }; questions: string[]; students: TableStudent[];
}) {
  const { t, lang } = useLang();
  const votes = (i: number) => students.filter((s) => s.question_vote === i).length;
  return (
    <FormPage title={t.msTitle(number)} lede={`${title[lang]}. ${t.msLede}`}>
      {questions.length > 0 && (
        <section className="ms-questions">
          <h3 className="label">{t.msGuiding}</h3>
          <ol>
            {questions.map((q, i) => (
              <li key={i}>
                <span className="body">{q}</span>
                <span className="label soft">{t.msVotes(votes(i))}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {students.length === 0 ? (
        <p className="body soft">{t.msNone}</p>
      ) : (
        <ul className="ms-students">
          {students.map((s, i) => (
            <li key={i}>
              <span className="body">
                {s.linkedin_url ? <a href={s.linkedin_url} target="_blank" rel="noopener noreferrer">{s.name} ↗</a> : s.name}
              </span>
              <span className="label soft">{[s.program, s.university, s.year === "1" ? t.year1 : t.year2].filter(Boolean).join(" · ")}</span>
              {s.question_vote !== null && questions[s.question_vote] && (
                <p className="ms-line"><span className="label soft">{t.msPicked}</span> {questions[s.question_vote]}</p>
              )}
              {s.question && <p className="ms-line"><span className="label soft">{t.msAsks}</span> “{s.question}”</p>}
            </li>
          ))}
        </ul>
      )}
    </FormPage>
  );
}
