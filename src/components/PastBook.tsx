"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useLang } from "./LangProvider";
import { formatEventDate } from "@/lib/i18n";
import { speakerLine } from "@/lib/seats";
import type { PublicEvent } from "@/lib/events";

type Page = { key: string; side: "left" | "right"; body: React.ReactNode };
const TURN_MS = 900;

/**
 * "Have a peek at previous dinners": the past dinners as a book, newest first.
 * Two pages per dinner (a photo, then what it was about); pages turn in 3D.
 * On a phone it's one page at a time, turning the same way.
 */
export function PastBook({ events, onClose }: { events: PublicEvent[]; onClose: () => void }) {
  const { t, lang } = useLang();
  const single = useSingle();
  const past = events.filter((e) => e.status === "past").sort((a, b) => b.number - a.number);

  // The pages in reading order: title, contents, then a photo and a text page per dinner, then the end.
  const content: React.ReactNode[] = [
    <div key="title" className="pb-center">
      <span className="runhead label soft">Sobremesa</span>
      <div className="word">{t.bookTitle}</div>
      <div className="meta soft">{t.bookCount(past.length)}</div>
    </div>,
    <div key="contents">
      <span className="runhead label soft">{t.bookContents}</span>
      <p className="text">{t.bookIntro}</p>
      <ol className="pb-contents label">
        {past.map((e, i) => (
          <li key={e.id}><span>No. {e.number} — {lang === "es" ? e.title_es : e.title_en}</span><span className="soft">{i * 2 + 3}</span></li>
        ))}
      </ol>
    </div>,
    ...past.flatMap((e) => {
      const title = lang === "es" ? e.title_es : e.title_en;
      const when = [formatEventDate(e.starts_at, lang), e.city && t[e.city]].filter(Boolean).join(" · ");
      const credits = speakerLine(e);
      const quote = e.quotes[0];
      return [
        <div key={`${e.id}-photo`} className="pb-photo">
          {e.photos[0] ? (
            <Image src={e.photos[0]} alt={title} fill sizes="(max-width: 760px) 90vw, 560px" />
          ) : (
            <div className="pb-number">No. {e.number}</div>
          )}
        </div>,
        <div key={`${e.id}-text`}>
          <span className="runhead label soft">No. {e.number}</span>
          <div className="pb-title">{title}</div>
          {when && <div className="meta soft">{when}</div>}
          {credits.length > 0 && <ul className="pb-credits label soft">{credits.map((c, i) => <li key={i}>{c}</li>)}</ul>}
          {quote && (
            <blockquote className="pb-quote">
              “{quote.text}”{quote.author && <span className="label soft"> — {quote.author}</span>}
            </blockquote>
          )}
          <Link className="pb-link label" href={`/cena/${e.number}`}>{t.bookSee} →</Link>
        </div>,
      ];
    }),
    <div key="end" className="pb-center">
      <div className="word">{t.bookEnd}</div>
      <Link className="pb-link label" href="/estudiante">{t.bookApply} →</Link>
    </div>,
  ];
  // Two pages per spread: keep it even.
  if (!single && content.length % 2) content.push(<div key="blank" />);
  const pages: Page[] = content.map((body, i) => ({
    key: String(i), side: single || i % 2 ? "right" : "left",
    body: <>{body}<span className="folio label soft">{i + 1}</span></>,
  }));

  // Leaves turn over: on a spread, each leaf is a right page with the next left page on its back.
  const leaves = single
    ? pages.slice(0, -1).map((front) => ({ front, back: null as Page | null }))
    : Array.from({ length: pages.length / 2 - 1 }, (_, i) => ({ front: pages[2 * i + 1], back: pages[2 * i + 2] }));
  const [turned, setAt] = useState(0); // leaves turned
  // Switching between one page and two (rotating a phone) changes how many leaves there are.
  const at = Math.min(turned, leaves.length);
  const [moving, setMoving] = useState<number | null>(null);

  const go = useCallback((dir: 1 | -1) => {
    const next = at + dir;
    if (next < 0 || next > leaves.length || moving !== null) return;
    setMoving(dir === 1 ? at : at - 1);
    setAt(next);
    window.setTimeout(() => setMoving(null), TURN_MS);
  }, [at, leaves.length, moving]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [go, onClose]);

  const z = (i: number) => (moving === i ? 1000 : i < at ? 100 + i : 100 - i);
  const base = single ? null : pages[0];
  const last = pages[pages.length - 1];

  return (
    <div className="pb-overlay" role="dialog" aria-modal="true" aria-label={t.bookTitle} onClick={onClose}>
      <div className="pb-wrap" onClick={(e) => e.stopPropagation()}>
        <button className="pb-close label" onClick={onClose}>{t.bookClose} ✕</button>
        <div className={`pb-book book ${single ? "single" : ""}`}>
          {base && <div className="page left pb-base">{base.body}</div>}
          <div className="page right pb-base pb-last">{last.body}</div>
          {leaves.map((leaf, i) => (
            <div
              key={leaf.front.key}
              className={`pb-leaf ${i < at ? "turned" : ""}`}
              style={{ zIndex: z(i) }}
              onClick={() => go(i < at ? -1 : 1)}
            >
              <div className="page right pb-face">{leaf.front.body}</div>
              <div className={`page ${single ? "right" : "left"} pb-face pb-back`}>{leaf.back?.body}</div>
            </div>
          ))}
        </div>
        <div className="pb-controls label">
          <button onClick={() => go(-1)} disabled={at === 0}>← {t.bookPrev}</button>
          <span className="soft">{at + 1} / {leaves.length + 1}</span>
          <button onClick={() => go(1)} disabled={at === leaves.length}>{t.bookNext} →</button>
        </div>
      </div>
    </div>
  );
}

/** One page at a time on narrow screens. */
function useSingle() {
  const [single, setSingle] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 760px)");
    const update = () => setSingle(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return single;
}
