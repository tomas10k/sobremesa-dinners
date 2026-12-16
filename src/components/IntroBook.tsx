"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLang } from "./LangProvider";
import { formatEventDate } from "@/lib/i18n";
import { speakerLine } from "@/lib/seats";
import type { PublicEvent } from "@/lib/events";

const TURN_MS = 900;
const MAX_PHOTOS = 3;

/**
 * The open book at the top of the home page: the definition and what Sobremesa is.
 * "Echa un vistazo a las cenas pasadas" turns its pages, in place, to the past dinners,
 * newest first: their photos on the left, what the night was about on the right.
 * On a phone the pages are stacked, so only the second page turns, one page at a time.
 */
export function IntroBook({ events }: { events: PublicEvent[] }) {
  const { t, lang } = useLang();
  const single = useSingle();
  const past = events.filter((e) => e.status === "past").sort((a, b) => b.number - a.number);

  const [turned, setTurned] = useState(0);
  const [moving, setMoving] = useState<number | null>(null);

  const definition = (
    <>
      <span className="runhead label soft">Sobremesa</span>
      <div className="word">so·bre·me·sa</div>
      <div className="meta soft">/so·βɾe·ˈme·sa/ &nbsp; <span>{t.pos}</span></div>
      <p className="text">{t.def}</p>
    </>
  );
  const about = (withTurn: boolean) => (
    <>
      <span className="runhead label soft">Dinners</span>
      <p className="text">{t.desc}</p>
      <p className="facts label soft">{t.facts}</p>
      {past.length > 0 && (
        <button className="ib-turn label" tabIndex={withTurn ? 0 : -1} onClick={(e) => { e.stopPropagation(); go(1); }}>
          {t.peek} →
        </button>
      )}
    </>
  );

  // Every page after the first, in reading order: what it is, then two pages per past dinner.
  const pages: React.ReactNode[] = [
    about(true),
    ...past.flatMap((e, i) => {
      const title = lang === "es" ? e.title_es : e.title_en;
      const when = [formatEventDate(e.starts_at, lang), e.city && t[e.city]].filter(Boolean).join(" · ");
      const credits = speakerLine(e);
      const quote = e.quotes[0];
      const photos = e.photos.slice(0, MAX_PHOTOS);
      const lastOne = i === past.length - 1;
      return [
        <>
          <span className="runhead label soft">No. {e.number}</span>
          {photos.length ? (
            <div className={`ib-photos n${photos.length}`}>
              {photos.map((src, j) => (
                <div key={src} className="ib-photo">
                  <Image src={src} alt={j === 0 ? title : ""} fill sizes="(max-width: 760px) 90vw, 520px" />
                </div>
              ))}
            </div>
          ) : (
            <div className="ib-number">No. {e.number}</div>
          )}
        </>,
        <>
          <span className="runhead label soft">No. {e.number}</span>
          <div className="ib-title">{title}</div>
          {when && <div className="meta soft">{when}</div>}
          {credits.length > 0 && <ul className="ib-credits label soft">{credits.map((c, k) => <li key={k}>{c}</li>)}</ul>}
          {quote && (
            <blockquote className="ib-quote">
              “{quote.text}”{quote.author && <span className="label soft"> — {quote.author}</span>}
            </blockquote>
          )}
          <Link className="ib-link label" href={`/cena/${e.number}`} onClick={(ev) => ev.stopPropagation()}>{t.bookSee} →</Link>
          <div className="ib-nav label">
            <button onClick={(ev) => { ev.stopPropagation(); go(-1); }}>← {t.bookPrev}</button>
            {lastOne
              ? <button onClick={(ev) => { ev.stopPropagation(); back(); }}>{t.bookStart} ↺</button>
              : <button onClick={(ev) => { ev.stopPropagation(); go(1); }}>{t.bookNext} →</button>}
          </div>
        </>,
      ];
    }),
  ];

  // Leaves that turn. Two pages a spread: each leaf is a right page with the next left page
  // on its back, and the last right page lies underneath. One page at a time: each page is a leaf.
  const leaves = single
    ? pages.slice(0, -1).map((front, i) => ({ front, back: null as React.ReactNode, n: i + 2 }))
    : Array.from({ length: Math.floor(pages.length / 2) }, (_, i) => ({ front: pages[2 * i], back: pages[2 * i + 1], n: 2 * i + 2 }));
  const under = pages[pages.length - 1];
  const at = Math.min(turned, leaves.length);

  function go(dir: 1 | -1) {
    const next = at + dir;
    if (next < 0 || next > leaves.length || moving !== null) return;
    setMoving(dir === 1 ? at : at - 1);
    setTurned(next);
    window.setTimeout(() => setMoving(null), TURN_MS);
  }
  function back() {
    if (moving !== null) return;
    setMoving(-1);
    setTurned(0);
    window.setTimeout(() => setMoving(null), TURN_MS);
  }

  const z = (i: number) => (moving === i ? 1000 : i < at ? 100 + i : 100 - i);
  const folio = (n: number) => <span className="folio label soft">{n}</span>;

  return (
    <div className={`book ib ${single ? "single" : ""}`}>
      <div className="page left">{definition}{folio(1)}</div>
      <div className="ib-slot">
        {/* Sizes the slot like the original second page; the pages that turn lie on top. */}
        <div className="page right ib-sizer" aria-hidden="true">{about(false)}{folio(2)}</div>
        {past.length > 0 && (
          <>
            <div className="page right ib-under" aria-hidden={at < leaves.length}>{under}{folio(pages.length + 1)}</div>
            {leaves.map((leaf, i) => (
              <div
                key={i}
                className={`ib-leaf ${i < at ? "turned" : ""}`}
                style={{ zIndex: z(i) }}
                aria-hidden={i !== at && i !== at - 1}
                onClick={() => go(i < at ? -1 : 1)}
              >
                <div className="page right ib-face">{leaf.front}{folio(leaf.n)}</div>
                {!single && <div className="page left ib-face ib-back">{leaf.back}{folio(leaf.n + 1)}</div>}
              </div>
            ))}
          </>
        )}
        {past.length === 0 && <div className="page right ib-only">{about(true)}{folio(2)}</div>}
      </div>
    </div>
  );
}

/** One page at a time where the book's pages are stacked. */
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
