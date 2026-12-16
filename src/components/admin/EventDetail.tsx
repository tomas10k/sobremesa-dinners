"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { CITY_OPTS, RESPONSE_LABEL, RSVP_LABEL, SEAT_STATUS, STUDENT_STATUS, dayLabel, eventLabel } from "@/lib/admin/columns";
import { formatPacific } from "@/lib/tz";
import type { AdminData, EventRow, EventSpeaker, SpeakerRow, StudentRow } from "@/lib/admin/types";
import { eventEmailStatus, unpaidStudents } from "@/lib/emails/due";
import { recipientsFor } from "@/lib/emails/recipients";
import { DECISION_KINDS, KIND_LABEL, dueAt, type EmailKind } from "@/lib/emails/schedule";
import { EmailComposer } from "./EmailComposer";
import { downloadFlyer } from "./flyer";
import { InviteButton, InviteLink } from "./Invites";
import { NewSpeaker } from "./NewSpeaker";
import type { AdminDb } from "./useAdminDb";

const STUDENT_SEATS = 12;
const SEATED: StudentRow["status"][] = ["accepted", "confirmed", "attended"];

export function EventDetail({ event, data, db, admin, onClose, initialEmail = null }: {
  event: EventRow;
  data: AdminData;
  db: AdminDb;
  admin: string;
  onClose: () => void;
  /** Opens this email's composer right away (from the morning reminder's link). */
  initialEmail?: EmailKind | null;
}) {
  const links = data.eventSpeakers.filter((l) => l.event_id === event.id);
  const speakers = links
    .map((l) => ({ link: l, speaker: data.speakers.find((s) => s.id === l.speaker_id) }))
    .filter((x) => x.speaker);
  const students = data.students.filter((s) => s.event_id === event.id);
  const confirmed = links.filter((l) => l.status === "confirmed").length;
  // In the order they were linked, like the public page.
  const confirmedSpeakers = speakers.filter((x) => x.link.status === "confirmed").map((x) => x.speaker!);
  const seated = students.filter((s) => SEATED.includes(s.status)).length;
  const unlinked = data.speakers.filter((s) => !links.some((l) => l.speaker_id === s.id));

  const [applyUrl, setApplyUrl] = useState("");
  const [qr, setQr] = useState("");
  const [openEssay, setOpenEssay] = useState<string | null>(null);
  // Opened from an email reminder, it starts on Correos.
  const [tab, setTab] = useState<Tab>("correos");
  const [statusFilter, setStatusFilter] = useState("");
  const [payFilter, setPayFilter] = useState<"" | "paid" | "unpaid">("");
  const shownStudents = students.filter((s) =>
    (!statusFilter || s.status === statusFilter) && (payFilter === "" || (payFilter === "paid") === s.paid));
  const [composing, setComposing] = useState<{ kind: EmailKind; only?: string } | null>(initialEmail ? { kind: initialEmail } : null);
  const holdSentAt = (speakerId: string) =>
    data.emailLog.find((l) => l.event_id === event.id && l.kind === "speaker_hold" && l.speaker_id === speakerId)?.sent_at ?? null;
  const unpaid = new Set(unpaidStudents(event, data).map((r) => r.id));
  useEffect(() => {
    const url = `${window.location.origin}/estudiante?cena=${event.number}`;
    QRCode.toDataURL(url, { width: 600, margin: 2, color: { dark: "#1f3a2e", light: "#ffffff" } }).then((png) => {
      setApplyUrl(url);
      setQr(png);
    });
  }, [event.number]);

  return (
    <div className="a-modal" role="dialog" aria-modal="true" onClick={onClose}>
      <aside className="a-panel" onClick={(e) => e.stopPropagation()}>
        <button className="a-close a-link" onClick={onClose} aria-label="Cerrar">Cerrar ✕</button>
        <h2>{eventLabel(event)}</h2>
        <p className="a-muted">
          {[formatPacific(event.starts_at) || "Fecha por definir", CITY_OPTS.find((c) => c.value === event.city)?.label, event.venue, event.sponsor && `Sponsor: ${event.sponsor}`]
            .filter(Boolean).join(" · ")}
        </p>
        <div className="a-row">
          {event.status !== "draft" && (
            <a className="a-link" href={`/cena/${event.number}`} target="_blank" rel="noopener noreferrer">Ver página pública ↗</a>
          )}
          {(["es", "en"] as const).map((lang) => (
            <button
              key={lang}
              className="a-btn"
              onClick={() =>
                downloadFlyer(event, confirmedSpeakers, lang).catch((err: Error) => window.alert(err.message))
              }
            >
              Descargar flyer ({lang.toUpperCase()})
            </button>
          ))}
        </div>

        <div className="a-meters">
          <Meter label="Speakers confirmados" value={confirmed} max={event.speakers_needed} />
          <Meter label="Estudiantes aceptados" value={seated} max={STUDENT_SEATS} note={`${students.length} aplicaron`} />
        </div>

        <nav className="a-tabs-inline a-panel-tabs" aria-label="Secciones de la cena">
          {TABS.map(([key, label]) => (
            <button key={key} aria-current={tab === key} onClick={() => setTab(key)}>
              {label}{key === "speakers" ? ` (${speakers.length})` : key === "estudiantes" ? ` (${students.length})` : ""}
            </button>
          ))}
        </nav>
        {tab === "correos" && (
          <>
          <h3>Correos</h3>
          <Decisions event={event} data={data} db={db} onCompose={(kind) => setComposing({ kind })} />
          <EmailsOverview event={event} data={data} onCompose={(kind) => setComposing({ kind })} />
          <div className="a-row">
            <span className="a-muted">Ver todos los correos en tu bandeja (solo a ustedes dos):</span>
            {(["es", "en"] as const).map((lang) => (
              <button key={lang} className="a-btn" onClick={() => db.sendSamples(event.id, lang)}>
                Mandarnos muestras ({lang.toUpperCase()})
              </button>
            ))}
          </div>
          <h3>Para los correos</h3>
          <EmailFields key={`${event.id}-${event.venue}-${event.venue_notes}-${event.price_usd}-${event.venmo_handle}-${event.zelle}-${event.zelle_name}-${event.hear_points.join("|")}-${(event.guiding_questions ?? []).join("|")}-${event.whatsapp_on}-${event.whatsapp_url}`} event={event} data={data} db={db} />

          </>
        )}
        {tab === "speakers" && (
          <>
          <h3>Speakers</h3>
          <p className="a-muted">
            En la página se ven los confirmados: rol y empresa siempre; nombre y foto solo si lo autorizaron.
          </p>
          {speakers.length === 0 && <p className="a-muted">Ningún speaker ligado todavía.</p>}
          <ul className="a-list">
            {speakers.map(({ link, speaker }) => (
              <li key={link.speaker_id}>
                <div>
                  <strong>{speaker!.name}</strong>
                  <span className="a-muted"> · {speaker!.role}, {speaker!.company}</span>
                  {link.source === "form" && <span className="a-tag">pidió esta cena</span>}
                  {link.status === "declined" && (
                    <span className="a-tag a-tag-warn">
                      No puede
                      {link.invite_response === "declined" && link.invite_response_at &&
                        ` · rechazó la invitación el ${new Date(link.invite_response_at).toLocaleDateString("es-MX", { day: "numeric", month: "short" })}`}
                    </span>
                  )}
                  {link.status === "confirmed" && (
                    <HoldStatus
                      sentAt={holdSentAt(link.speaker_id)}
                      response={link.invite_response}
                      blocked={!event.starts_at ? "la cena no tiene fecha" : !speaker!.email ? "no tiene email" : null}
                      onSend={() => setComposing({ kind: "speaker_hold", only: link.speaker_id })}
                    />
                  )}
                  <SpeakerPublic speaker={speaker!} db={db} />
                  <div className="a-public">
                    {data.invites
                      .filter((inv) => inv.speaker_id === link.speaker_id && inv.event_id === event.id)
                      .map((inv) => (
                        <span key={inv.id} className="a-row">
                          <span className="a-tag">
                            {RESPONSE_LABEL[inv.response]}
                            {inv.chosen_date && `: ${dayLabel(inv.chosen_date)}`}
                          </span>
                          <span className="a-muted">{inv.dates.map(dayLabel).join(" · ")}</span>
                          <InviteLink code={inv.code} db={db} />
                        </span>
                      ))}
                    <InviteButton speakerId={link.speaker_id} eventId={event.id} db={db} />
                  </div>
                </div>
                <div className="a-row">
                  <select value={link.status} onChange={(e) => db.setSeat(event.id, link.speaker_id, e.target.value as EventSpeaker["status"])}>
                    {SEAT_STATUS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  <button className="a-link" onClick={() => db.removeSeat(event.id, link.speaker_id)}>Quitar</button>
                </div>
              </li>
            ))}
          </ul>
          {unlinked.length > 0 && (
            <label className="a-add">
              Agregar speaker
              <select value="" onChange={(e) => e.target.value && db.linkSpeakers(event.id, [e.target.value], "invited")}>
                <option value="">Elige…</option>
                {unlinked.map((s) => <option key={s.id} value={s.id}>{s.name} — {s.company}</option>)}
              </select>
            </label>
          )}
          <NewSpeaker eventId={event.id} db={db} />

          </>
        )}
        {tab === "estudiantes" && (
          <>
          <h3>Estudiantes</h3>
          {students.length === 0 && <p className="a-muted">Nadie ha aplicado todavía.</p>}
          {students.length > 0 && (
            <div className="a-row">
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filtrar por estado">
                <option value="">Todos los estados ({students.length})</option>
                {STUDENT_STATUS.map((o) => {
                  const n = students.filter((s) => s.status === o.value).length;
                  return n ? <option key={o.value} value={o.value}>{o.label} ({n})</option> : null;
                })}
              </select>
              <div className="a-tabs-inline">
                {([["", "Todos"], ["paid", "Pagaron"], ["unpaid", "No han pagado"]] as const).map(([v, label]) => (
                  <button key={v} aria-current={payFilter === v} onClick={() => setPayFilter(v)}>{label}</button>
                ))}
              </div>
              <span className="a-muted">{shownStudents.length} de {students.length}</span>
            </div>
          )}
          <ul className="a-list">
            {shownStudents.map((s) => (
              <li key={s.id}>
                <div>
                  <strong>{s.name}</strong>
                  <span className="a-muted"> · {s.university}, {s.program}, {s.year === "1" ? "1er" : "2o"} año</span>
                  <button className="a-link" onClick={() => setOpenEssay(openEssay === s.id ? null : s.id)}>
                    {openEssay === s.id ? "Ocultar ensayo" : "Ver ensayo"}
                  </button>
                  {openEssay === s.id && <p className="a-essay">{s.essay}</p>}
                  {s.question_vote !== null && event.guiding_questions?.[s.question_vote] && (
                    <p className="a-muted">Votó por: {event.guiding_questions[s.question_vote]}</p>
                  )}
                  {s.question && <p className="a-muted">Su pregunta para los speakers: “{s.question}”</p>}
                  <div className="a-public">
                    {s.seat_confirmed_at && <span className="a-tag">confirmó su lugar</span>}
                    {s.invite_response && <span className={`a-tag ${s.invite_response === "declined" ? "a-tag-warn" : ""}`}>{RSVP_LABEL[s.invite_response]}</span>}
                    {s.status === "cancelled" && s.cancelled_at && (
                      <span className="a-tag a-tag-warn">canceló el {new Date(s.cancelled_at).toLocaleDateString("es-MX", { day: "numeric", month: "short" })}</span>
                    )}
                    {s.dietary && <span className="a-tag">dieta: {s.dietary}</span>}
                    {unpaid.has(s.id) && <span className="a-tag a-tag-warn">48 h sin pagar</span>}
                  </div>
                </div>
                <div className="a-row">
                  <label className="a-inline">
                    <input type="checkbox" checked={s.paid} onChange={() => db.setPaid(s.id, !s.paid)} />
                    Pagó
                  </label>
                  <select value={s.status} onChange={(e) => db.update("students", s.id, { status: e.target.value })}>
                    {STUDENT_STATUS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
              </li>
            ))}
          </ul>

          <h3>Aplicación para estudiantes</h3>
          {!event.applications_open && (
            <p className="a-warn">Las aplicaciones están cerradas: el link no mostrará esta cena hasta que las abras.</p>
          )}
          <div className="a-qr">
            {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL, nothing to optimize */}
            {qr && <img src={qr} alt={`Código QR para aplicar a la cena No. ${event.number}`} width={140} height={140} />}
            <div>
              <code>{applyUrl}</code>
              <div className="a-row">
                <button className="a-btn" onClick={() => navigator.clipboard.writeText(applyUrl).then(() => db.refresh("Link copiado."))}>Copiar link</button>
                {qr && <a className="a-btn" href={qr} download={`sobremesa-no-${event.number}-qr.png`}>Descargar QR</a>}
                <button
                  className="a-btn"
                  onClick={() => db.update("events", event.id, { applications_open: !event.applications_open })}
                >
                  {event.applications_open ? "Cerrar aplicaciones" : "Abrir aplicaciones"}
                </button>
              </div>
            </div>
          </div>
          </>
        )}
        {tab === "pagina" && (
          <>
          <h3>Página pública</h3>
          <DescriptionEditor key={event.id} event={event} db={db} />

          <h3>Fotos de la cena</h3>
          <p className="a-muted">Se muestran en la página cuando la cena ya pasó. La primera es la grande.</p>
          <EventPhotos event={event} db={db} />

          <h3>Takeaways (opcional)</h3>
          <p className="a-muted">Hasta 3. Aparecen debajo de las fotos cuando la cena ya pasó.</p>
          <QuotesEditor key={`${event.id}-${JSON.stringify(event.quotes)}`} event={event} db={db} />

          </>
        )}
      </aside>
      {composing && (
        <EmailComposer event={event} kind={composing.kind} only={composing.only} data={data} db={db} admin={admin} onClose={() => setComposing(null)} />
      )}
    </div>
  );
}

/** Whether this speaker already has the calendar placeholder, or a button to send it. */
function HoldStatus({ sentAt, response, blocked, onSend }: {
  sentAt: string | null; response: EventSpeaker["invite_response"]; blocked: string | null; onSend: () => void;
}) {
  if (sentAt) {
    return (
      <span className="a-row">
        <span className="a-tag">placeholder enviado {new Date(sentAt).toLocaleDateString("es-MX", { day: "numeric", month: "short" })}</span>
        <span className={`a-tag ${response === "declined" ? "a-tag-warn" : ""}`}>{response ? RSVP_LABEL[response] : "sin respuesta todavía"}</span>
        <button className="a-link" onClick={onSend}>Reenviar</button>
      </span>
    );
  }
  return (
    <button className="a-btn" disabled={Boolean(blocked)} title={blocked ? `No se puede: ${blocked}.` : undefined} onClick={onSend}>
      Mandar placeholder
    </button>
  );
}

/**
 * The students' answers go out together: once everyone is Aceptado, Lista de espera or
 * No seleccionado, one button sends each their email (only to whoever hasn't had theirs).
 */
function Decisions({ event, data, db, onCompose }: { event: EventRow; data: AdminData; db: AdminDb; onCompose: (k: EmailKind) => void }) {
  const [busy, setBusy] = useState(false);
  const groups = DECISION_KINDS.map((kind) => {
    const all = recipientsFor(kind, event, data);
    return { kind, pending: all.filter((r) => r.email && !r.sentAt).length, sent: all.filter((r) => r.sentAt).length };
  });
  const total = groups.reduce((n, g) => n + g.pending, 0);
  const undecided = data.students.filter((s) => s.event_id === event.id && s.status === "applied").length;
  const noPay = groups[0].pending > 0 && (event.price_usd === null || (!event.zelle && !event.venmo_handle));
  const NAME = { student_week: "con lugar", student_waitlist: "en lista de espera", student_no: "no seleccionados" } as const;

  async function send() {
    const lines = groups.filter((g) => g.pending).map((g) => `${g.pending} ${NAME[g.kind]}`).join(", ");
    if (!window.confirm(`¿Mandar las decisiones ahora? ${lines}.${undecided ? `\n\n${undecided} siguen en “Aplicó” y no reciben nada.` : ""}`)) return;
    setBusy(true);
    await db.sendDecisions(event.id);
    setBusy(false);
  }

  return (
    <div className="a-decisions">
      <div>
        <strong>Decisiones de estudiantes</strong>
        <div className="a-muted">
          {groups.map((g, i) => (
            <span key={g.kind}>
              {i > 0 && " · "}
              <button className="a-link" title="Revisar el texto" onClick={() => onCompose(g.kind)}>
                {g.pending} {NAME[g.kind]}
              </button>
              {g.sent > 0 && ` (${g.sent} ya avisados)`}
            </span>
          ))}
        </div>
        {undecided > 0 && <p className="a-warn">{undecided} estudiante(s) siguen en “Aplicó”: decide antes de mandar, o se quedan sin correo.</p>}
        {noPay && <p className="a-warn">Falta el precio o el Zelle/Venmo (en “Para los correos”): “Tienes lugar” saldría sin el pago.</p>}
      </div>
      <button className="a-btn primary" disabled={busy || total === 0} onClick={send}>
        {busy ? "Enviando…" : `Mandar decisiones (${total})`}
      </button>
    </div>
  );
}

type Tab = "correos" | "speakers" | "estudiantes" | "pagina";
const TABS: [Tab, string][] = [["correos", "Correos"], ["speakers", "Speakers"], ["estudiantes", "Estudiantes"], ["pagina", "Página y fotos"]];

const STATE_LABEL = { none: "Sin destinatarios", waiting: "Programado", due: "Toca enviar", done: "Enviado", missed: "Ya pasó" } as const;

/** The dinner's emails in order, with where each stands. */
function EmailsOverview({ event, data, onCompose }: { event: EventRow; data: AdminData; onCompose: (k: EmailKind) => void }) {
  return (
    <ul className="a-list">
      {eventEmailStatus(event, data).map((s) => {
        const due = dueAt(s.kind, event.starts_at);
        return (
          <li key={s.kind}>
            <div>
              <strong>{KIND_LABEL[s.kind]}</strong>
              <div className="a-muted">
                {s.kind === "speaker_hold" ? "A mano, desde cada speaker (en “Speakers”, abajo)" : due ? formatPacific(due.toISOString()) : "Cuando la cena tenga fecha"}
                {s.eligible > 0 && ` · ${s.sent} de ${s.eligible} enviados`}
                {s.noEmail > 0 && ` · ${s.noEmail} sin email`}
              </div>
            </div>
            <div className="a-row">
              <span className={`a-tag a-state-${s.state}`}>{s.kind === "speaker_hold" && s.state === "due" ? "Pendiente" : STATE_LABEL[s.state]}</span>
              <button className={`a-btn ${s.state === "due" ? "primary" : ""}`} onClick={() => onCompose(s.kind)}>Revisar y enviar</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Price, how students pay (Zelle or Venmo, per dinner) and what the students want to hear. */
function EmailFields({ event, data, db }: { event: EventRow; data: AdminData; db: AdminDb }) {
  const students = data.students.filter((s) => s.event_id === event.id);
  const [price, setPrice] = useState(event.price_usd === null ? "" : String(event.price_usd));
  const [venmo, setVenmo] = useState(event.venmo_handle ?? "");
  // Usually the same from one dinner to the next: start from the last one that had it.
  const [zelle, setZelle] = useState(event.zelle ?? data.events.find((e) => e.zelle)?.zelle ?? "");
  // Whose Zelle it is: remembered from any dinner that used the same number.
  const knownName = (z: string) => data.events.find((e) => e.zelle === z.trim() && e.zelle_name)?.zelle_name ?? "";
  const [zelleName, setZelleName] = useState(event.zelle_name ?? knownName(zelle));
  const [points, setPoints] = useState(() => Array.from({ length: 3 }, (_, i) => event.hear_points[i] ?? ""));
  const [guiding, setGuiding] = useState(() => Array.from({ length: 3 }, (_, i) => event.guiding_questions?.[i] ?? ""));
  const [venue, setVenue] = useState(event.venue ?? "");
  const [notes, setNotes] = useState(event.venue_notes ?? "");
  // The community link rarely changes: start from the last dinner that had one.
  const lastLink = data.events.find((e) => e.whatsapp_url)?.whatsapp_url ?? "";
  const [waOn, setWaOn] = useState(event.whatsapp_on);
  const [waUrl, setWaUrl] = useState(event.whatsapp_url ?? lastLink);
  const handles = [...new Set(data.events.map((e) => e.venmo_handle).filter(Boolean))] as string[];
  const cleanVenmo = venmo.trim().replace(/^@/, "");
  const next = {
    venue: venue.trim() || null,
    venue_notes: notes.trim() || null,
    price_usd: price.trim() === "" ? null : Number(price),
    venmo_handle: cleanVenmo || null,
    zelle: zelle.trim() || null,
    zelle_name: zelleName.trim() || null,
    hear_points: points.map((p) => p.trim()).filter(Boolean),
    guiding_questions: guiding.map((p) => p.trim()).filter(Boolean),
    whatsapp_on: waOn && Boolean(waUrl.trim()),
    whatsapp_url: waUrl.trim() || null,
  };
  const changed =
    next.venue !== event.venue || next.venue_notes !== event.venue_notes ||
    next.price_usd !== event.price_usd || next.venmo_handle !== event.venmo_handle || next.zelle !== event.zelle || next.zelle_name !== event.zelle_name ||
    JSON.stringify(next.hear_points) !== JSON.stringify(event.hear_points) ||
    JSON.stringify(next.guiding_questions) !== JSON.stringify(event.guiding_questions ?? []) ||
    next.whatsapp_on !== event.whatsapp_on || next.whatsapp_url !== event.whatsapp_url;
  return (
    <div className="a-grid">
      <label className="span2">Dirección (va en los correos del día antes, con link a Google Maps)
        <input value={venue} maxLength={200} onChange={(e) => setVenue(e.target.value)} placeholder="100 Example Street, San Francisco, CA" />
      </label>
      {/^https?:\/\//i.test(venue.trim()) && (
        <p className="a-warn span2">Escribe la dirección (calle y número), no el link: el link a Google Maps se arma solo a partir de la dirección.</p>
      )}
      <label className="span2">Notas para llegar (opcional)
        <input value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} placeholder="Toca el timbre de Sobremesa; estamos en el 2o piso." />
      </label>
      <label>Precio por estudiante (USD)
        <input type="number" min={0} max={500} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="18" />
      </label>
      <label>Zelle que cobra esta cena (teléfono o email)
        <input value={zelle} maxLength={80} placeholder="(555) 123-4567"
          onChange={(e) => { setZelle(e.target.value); const n = knownName(e.target.value); if (n) setZelleName(n); }} />
      </label>
      <label>A nombre de (como aparece en el banco, con los dos apellidos)
        <input value={zelleName} maxLength={120} onChange={(e) => setZelleName(e.target.value)} placeholder="Nombre Apellido Apellido" />
      </label>
      <label>Venmo (opcional; si hay Zelle, los correos piden Zelle)
        <input list="venmo-handles" value={venmo} onChange={(e) => setVenmo(e.target.value)} placeholder="usuario-de-venmo" />
        <datalist id="venmo-handles">{handles.map((h) => <option key={h} value={h} />)}</datalist>
      </label>
      <p className="a-muted span2">
        Preguntas guía (hasta 3). Al aplicar, cada estudiante vota por la que más le interesa; en “La mesa está puesta”
        los speakers las ven en lugar del tema, con cuántos votos tiene cada una.
        {students.some((s) => s.question_vote !== null) && " Ojo: ya hay votos; si cambias el orden, los votos se quedan con el número de pregunta."}
      </p>
      {guiding.map((p, i) => (
        <label key={`g${i}`} className="span2">Pregunta guía {i + 1}
          <input value={p} maxLength={300} onChange={(e) => setGuiding(guiding.map((x, j) => (j === i ? e.target.value : x)))} />
        </label>
      ))}
      <p className="a-muted span2">Lo que los estudiantes quieren escuchar (va en “La mesa está puesta”). Hasta 3.</p>
      {points.map((p, i) => (
        <label key={i} className="span2">Punto {i + 1}
          <input value={p} maxLength={300} onChange={(e) => setPoints(points.map((x, j) => (j === i ? e.target.value : x)))} />
        </label>
      ))}
      <label className="a-inline span2">
        <input type="checkbox" checked={waOn} onChange={(e) => setWaOn(e.target.checked)} />
        Invitar a la comunidad de WhatsApp en los “gracias” (solo si todos los speakers de esta cena aceptaron)
      </label>
      <label className="span2">Link de la comunidad
        <input value={waUrl} onChange={(e) => setWaUrl(e.target.value)} placeholder="https://chat.whatsapp.com/…" />
      </label>
      <div className="a-row">
        <button className="a-btn primary" disabled={!changed} onClick={() => db.update("events", event.id, next)}>Guardar</button>
      </div>
    </div>
  );
}

function EventPhotos({ event, db }: { event: EventRow; db: AdminDb }) {
  const [uploading, setUploading] = useState(false);
  return (
    <>
      {event.photos.length > 0 && (
        <ul className="a-photos">
          {event.photos.map((url, i) => (
            <li key={url}>
              {/* eslint-disable-next-line @next/next/no-img-element -- admin thumbnail */}
              <img src={url} alt={`Foto ${i + 1}`} />
              <div className="a-row">
                <button className="a-link" disabled={i === 0} onClick={() => db.moveEventPhoto(event, i, -1)} aria-label="Mover antes">←</button>
                <button className="a-link" disabled={i === event.photos.length - 1} onClick={() => db.moveEventPhoto(event, i, 1)} aria-label="Mover después">→</button>
                <button className="a-link" onClick={() => window.confirm("¿Quitar esta foto?") && db.removeEventPhoto(event, url)}>Quitar</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <label className="a-btn" style={{ justifySelf: "start" }}>
        {uploading ? "Subiendo…" : "+ Subir fotos"}
        <input
          type="file"
          accept="image/*"
          multiple
          hidden
          disabled={uploading}
          onChange={async (e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (!files.length) return;
            setUploading(true);
            await db.addEventPhotos(event, files);
            setUploading(false);
          }}
        />
      </label>
    </>
  );
}

function QuotesEditor({ event, db }: { event: EventRow; db: AdminDb }) {
  const [quotes, setQuotes] = useState(() =>
    Array.from({ length: 3 }, (_, i) => event.quotes[i] ?? { text: "", author: "" }),
  );
  const clean = quotes
    .map((q) => ({ text: q.text.trim(), author: q.author.trim() }))
    .filter((q) => q.text);
  const changed = JSON.stringify(clean) !== JSON.stringify(event.quotes);
  const set = (i: number, k: "text" | "author", v: string) =>
    setQuotes(quotes.map((q, j) => (j === i ? { ...q, [k]: v } : q)));
  return (
    <div className="a-grid">
      {quotes.map((q, i) => (
        <div key={i} className="span2 a-grid a-quote">
          <label className="span2">Takeaway {i + 1}
            <textarea rows={2} maxLength={400} value={q.text} onChange={(e) => set(i, "text", e.target.value)} />
          </label>
          <label className="span2">Quién lo dijo (opcional)
            <input value={q.author} maxLength={120} placeholder="Ej. Ana López, VP Product en Mercado Libre" onChange={(e) => set(i, "author", e.target.value)} />
          </label>
        </div>
      ))}
      <div className="a-row">
        <button className="a-btn primary" disabled={!changed} onClick={() => db.update("events", event.id, { quotes: clean })}>
          Guardar takeaways
        </button>
      </div>
    </div>
  );
}

function DescriptionEditor({ event, db }: { event: EventRow; db: AdminDb }) {
  const [es, setEs] = useState(event.description_es ?? "");
  const [en, setEn] = useState(event.description_en ?? "");
  const changed = es !== (event.description_es ?? "") || en !== (event.description_en ?? "");
  const clean = (v: string) => v.trim() || null;
  return (
    <div className="a-grid">
      <label className="span2">Descripción del tema (ES)
        <textarea rows={4} value={es} onChange={(e) => setEs(e.target.value)} maxLength={2000} />
      </label>
      <label className="span2">Descripción del tema (EN)
        <textarea rows={4} value={en} onChange={(e) => setEn(e.target.value)} maxLength={2000} placeholder="Si lo dejas vacío, se muestra la de español" />
      </label>
      <div className="a-row">
        <button
          className="a-btn primary"
          disabled={!changed}
          onClick={() => db.update("events", event.id, { description_es: clean(es), description_en: clean(en) })}
        >
          Guardar descripción
        </button>
      </div>
    </div>
  );
}

/** Consent toggle and photo for one speaker. */
function SpeakerPublic({ speaker, db }: { speaker: SpeakerRow; db: AdminDb }) {
  const [uploading, setUploading] = useState(false);
  return (
    <>
    <label className="a-bio">
      <span className="a-muted">Bio corta (va en los correos)</span>
      <textarea
        key={speaker.bio ?? ""}
        rows={2}
        maxLength={400}
        defaultValue={speaker.bio ?? ""}
        placeholder="Una o dos líneas: qué hace y de dónde viene."
        onBlur={(e) => {
          const bio = e.target.value.trim() || null;
          if (bio !== (speaker.bio ?? null)) db.update("speakers", speaker.id, { bio });
        }}
      />
    </label>
    <div className="a-public">
      {/* eslint-disable-next-line @next/next/no-img-element -- small admin thumbnail */}
      {speaker.photo_url && <img src={speaker.photo_url} alt="" width={48} height={60} />}
      <label className="a-inline">
        <input
          type="checkbox"
          checked={speaker.public_profile}
          onChange={() => db.update("speakers", speaker.id, { public_profile: !speaker.public_profile })}
        />
        Autorizó nombre y foto
      </label>
      <label className="a-btn">
        {uploading ? "Subiendo…" : speaker.photo_url ? "Cambiar foto" : "Subir foto"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          disabled={uploading}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setUploading(true);
            await db.uploadPhoto(speaker.id, file);
            setUploading(false);
          }}
        />
      </label>
      {speaker.photo_url && (
        <button className="a-link" onClick={() => db.removePhoto(speaker.id, speaker.photo_url!)}>Quitar foto</button>
      )}
    </div>
    <SpeakerContact speaker={speaker} db={db} />
    </>
  );
}

/** How students may reach this speaker after the dinner: it goes in the students' thank-you. */
function SpeakerContact({ speaker, db }: { speaker: SpeakerRow; db: AdminDb }) {
  const ways = [
    { key: "contact_whatsapp", label: "WhatsApp", missing: !speaker.phone?.trim() && "falta su WhatsApp" },
    { key: "contact_email", label: "Email", missing: !speaker.email && "falta su email" },
    { key: "contact_linkedin", label: "LinkedIn", missing: !speaker.linkedin_url && "falta su LinkedIn" },
  ] as const;
  return (
    <div className="a-public">
      <span className="a-muted">Los estudiantes pueden contactarle por (va en el “gracias”, solo con su OK):</span>
      {ways.map((w) => (
        <label key={w.key} className="a-inline" title={w.missing || undefined}>
          <input type="checkbox" checked={speaker[w.key]} disabled={Boolean(w.missing) && !speaker[w.key]}
            onChange={() => db.update("speakers", speaker.id, { [w.key]: !speaker[w.key] })} />
          {w.label}{w.missing && <span className="a-muted"> ({w.missing})</span>}
        </label>
      ))}
      <input
        key={speaker.phone ?? ""}
        className="a-phone"
        defaultValue={speaker.phone ?? ""}
        maxLength={30}
        placeholder="WhatsApp: +1 415 555 0100"
        aria-label="WhatsApp del speaker"
        onBlur={(e) => {
          const phone = e.target.value.trim() || null;
          if (phone !== (speaker.phone ?? null)) db.update("speakers", speaker.id, { phone });
        }}
      />
    </div>
  );
}

function Meter({ label, value, max, note }: { label: string; value: number; max: number; note?: string }) {
  const pct = max ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="a-meter">
      <div className="a-meter-top"><span>{label}</span><strong>{value} / {max}</strong></div>
      <div className="a-meter-bar"><div style={{ width: `${pct}%` }} /></div>
      {note && <span className="a-muted">{note}</span>}
    </div>
  );
}
