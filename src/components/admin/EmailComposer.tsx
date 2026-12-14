"use client";

import { useMemo, useState } from "react";
import type { AdminData, EventRow } from "@/lib/admin/types";
import { emailContext, recipientsFor } from "@/lib/emails/recipients";
import { defaultDraft, renderEmail, type Draft } from "@/lib/emails/render";
import { KIND_LABEL, WITH_INVITE, audienceOf, dueAt, type EmailKind } from "@/lib/emails/schedule";
import type { Lang } from "@/lib/i18n";
import { ORGANIZERS, SITE_URL } from "@/lib/site";
import { formatPacific } from "@/lib/tz";
import type { AdminDb } from "./useAdminDb";

const LANGS: Lang[] = ["es", "en"];
const DELIVERY_LABEL = { delivered: "le llegó", clicked: "le llegó · abrió un link", bounced: "rebotó: revisa el email" } as const;

/** Review, edit, preview and send one of a dinner's emails. Nothing goes out without "Enviar". */
export function EmailComposer({ event, kind, data, db, admin, onClose, only }: {
  event: EventRow;
  kind: EmailKind;
  data: AdminData;
  db: AdminDb;
  /** The signed-in admin's email, for "marked as sent by". */
  admin: string;
  onClose: () => void;
  /** Start with just this person checked (the placeholder, sent from one speaker). */
  only?: string;
}) {
  const recipients = useMemo(() => recipientsFor(kind, event, data), [kind, event, data]);
  const [selected, setSelected] = useState(() =>
    new Set(recipients.filter((r) => r.email && (only ? r.id === only : !r.sentAt)).map((r) => r.id)));
  const [drafts, setDrafts] = useState<Record<Lang, Draft>>(() =>
    Object.fromEntries(LANGS.map((lang) => {
      const saved = data.emailDrafts.find((d) => d.event_id === event.id && d.kind === kind && d.lang === lang);
      return [lang, saved
        ? { subject: saved.subject, intro: saved.intro, recap: saved.recap ?? "", photos: saved.photos ?? true }
        : defaultDraft({ kind, lang })];
    })) as Record<Lang, Draft>,
  );
  const [editLang, setEditLang] = useState<Lang>(() => (recipients.some((r) => r.lang === "es") || !recipients.length ? "es" : "en"));
  const [previewId, setPreviewId] = useState(only ?? recipients[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState(false);

  const preview = recipients.find((r) => r.id === previewId) ?? recipients[0];
  // The preview (and the test) is in the language being edited, so what you see is what you're writing.
  const ctx = preview ? emailContext(kind, event, { ...preview, lang: editLang }, data, SITE_URL) : null;
  const rendered = ctx ? renderEmail(ctx, drafts[editLang]) : null;
  const chosen = recipients.filter((r) => selected.has(r.id));
  const due = dueAt(kind, event.starts_at);

  const speakerBefore = kind === "speaker_day";
  const after = kind.endsWith("_after");
  const forStudentPay = kind === "student_week" || kind === "student_day";
  const noBio = ctx ? ctx.speakers.filter((s) => !s.bio).map((s) => s.name.split(" ")[0]) : [];
  const noLinkedIn = ctx ? ctx.students.filter((s) => !s.linkedin_url).length : 0;
  const warnings = [
    !event.starts_at && "La cena no tiene fecha.",
    kind === "student_week" && (event.price_usd === null || (!event.zelle && !event.venmo_handle)) &&
      "Falta el precio o el Zelle/Venmo de esta cena (en “Para los correos”): el correo saldría sin el pago.",
    forStudentPay && event.zelle && !event.zelle_name?.trim() &&
      "Falta “A nombre de” del Zelle (en “Para los correos”): el correo sale solo con el número.",
    speakerBefore && event.hear_points.length === 0 &&
      "Faltan “lo que los estudiantes quieren escuchar” (en “Para los correos”): esa sección no va a salir.",
    (speakerBefore || kind === "student_week") && noBio.length > 0 &&
      `Sin bio: ${noBio.join(", ")}. Sale su rol y empresa; agrega la bio en la pestaña Speakers.`,
    kind === "student_week" && ctx && ctx.speakers.length > 0 && !ctx.speakers.some((s) => s.shown) &&
      "Ningún speaker autorizó mostrar su nombre, así que “Quién va a estar” no sale. Márcalo en la pestaña Speakers.",
    speakerBefore && noLinkedIn > 0 && `${noLinkedIn} estudiante(s) sin LinkedIn: sale solo su nombre.`,
    kind.endsWith("_day") && !event.venue && "Falta el lugar: el recordatorio es el que lleva la dirección.",
    kind.endsWith("_day") && /^https?:\/\//i.test(event.venue?.trim() ?? "") &&
      "La dirección es un link: el correo dirá “Ver la ubicación en Google Maps” en vez de la dirección. Escribe la calle y el número en “Para los correos”.",
    !after && ORGANIZERS.length === 0 &&
      "Faltan los WhatsApp de los organizadores (NEXT_PUBLIC_ORGANIZER_WHATSAPP en Vercel): sale sin los botones de WhatsApp.",
  ].filter(Boolean) as string[];

  const setDraft = (patch: Partial<Draft>) => setDrafts({ ...drafts, [editLang]: { ...drafts[editLang], ...patch } });

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  async function send(test: boolean) {
    // A test is the preview, as that person would get it, sent to you.
    const ids = test ? (preview ? [preview.id] : []) : chosen.map((r) => r.id);
    if (!ids.length) return;
    if (!test && !window.confirm(`¿Enviar “${KIND_LABEL[kind]}” a ${ids.length} persona(s)?`)) return;
    setBusy(true);
    const ok = await db.sendEmail({ event_id: event.id, kind, recipient_ids: ids, drafts, test, ...(test ? { lang: editLang } : {}) });
    setBusy(false);
    if (ok && !test) onClose();
  }

  return (
    // Opens on top of the dinner panel: a click outside closes only this.
    <div className="a-modal" role="dialog" aria-modal="true" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div className="a-composer" onClick={(e) => e.stopPropagation()}>
        <button className="a-close a-link" onClick={onClose} aria-label="Cerrar">Cerrar ✕</button>
        <h2>{KIND_LABEL[kind]}</h2>
        <p className="a-muted">
          No. {event.number} — {event.title_es}
          {due && ` · Toca el ${formatPacific(due.toISOString())}`}
        </p>
        {warnings.map((w) => <p key={w} className="a-warn">{w}</p>)}

        <div className="a-composer-grid">
          <div className="a-composer-side">
            <h3>Para ({chosen.length})</h3>
            {recipients.length === 0 && <p className="a-muted">Nadie todavía: confirma speakers o acepta estudiantes primero.</p>}
            <ul className="a-list">
              {recipients.map((r) => (
                <li key={r.id}>
                  <label className="a-inline">
                    <input type="checkbox" disabled={!r.email} checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
                    <span>
                      {r.name} <span className="a-muted">· {r.lang.toUpperCase()}</span>
                      {!r.email && <span className="a-tag">sin email</span>}
                      {r.sentAt && <span className="a-tag">enviado {new Date(r.sentAt).toLocaleDateString("es-MX", { day: "numeric", month: "short" })}</span>}
                      {r.delivery && <span className={`a-tag ${r.delivery === "bounced" ? "a-tag-warn" : ""}`}>{DELIVERY_LABEL[r.delivery]}</span>}
                      {kind.startsWith("student") && !r.paid && <span className="a-tag">no ha pagado</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>

            <h3>Texto</h3>
            <div className="a-tabs-inline">
              {LANGS.map((lang) => (
                <button key={lang} aria-current={editLang === lang} onClick={() => setEditLang(lang)}>
                  {lang.toUpperCase()} ({recipients.filter((r) => r.lang === lang).length})
                </button>
              ))}
            </div>
            <div className="a-grid">
              <label className="span2">Asunto
                <input value={drafts[editLang].subject} maxLength={200}
                  onChange={(e) => setDraft({ subject: e.target.value })} />
              </label>
              <label className="span2">Primer párrafo
                <textarea rows={6} value={drafts[editLang].intro} maxLength={2000}
                  onChange={(e) => setDraft({ intro: e.target.value })} />
              </label>
              {after && (
                <>
                  <label className="span2">Lo que nos llevamos (opcional)
                    <textarea rows={6} value={drafts[editLang].recap ?? ""} maxLength={3000}
                      placeholder="Un resumen corto de la noche: ideas que se quedaron en la mesa. Vacío = no sale."
                      onChange={(e) => setDraft({ recap: e.target.value })} />
                  </label>
                  <label className="a-inline span2">
                    <input type="checkbox" checked={drafts[editLang].photos !== false} disabled={event.photos.length === 0}
                      onChange={(e) => setDraft({ photos: e.target.checked })} />
                    {event.photos.length
                      ? `Incluir las fotos de la cena (${Math.min(event.photos.length, 9)})`
                      : "Incluir fotos: todavía no hay (súbelas en “Fotos de la cena” si quieres que salgan)"}
                  </label>
                </>
              )}
              <p className="a-muted span2">
                {"{name}"} se cambia por el nombre de cada quien, {"{number}"} por el número, {"{topic}"} por el tema
                y {"{seats}"} por cuántos estudiantes tienen lugar. El resto del correo sale de los datos de la cena.
                Cada persona lo recibe en su idioma (ES/EN junto a su nombre).
              </p>
              <div className="a-row span2">
                <button className="a-link" onClick={() => setDrafts({ ...drafts, [editLang]: defaultDraft({ kind, lang: editLang }) })}>
                  Volver al texto original
                </button>
                <button className="a-btn" onClick={() => db.saveDrafts(event.id, kind, drafts)}>Guardar texto</button>
              </div>
            </div>
          </div>

          <div className="a-composer-preview">
            <div className="a-row">
              <span className="a-muted">Vista previa como</span>
              <select value={preview?.id ?? ""} onChange={(e) => setPreviewId(e.target.value)}>
                {recipients.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              <span className="a-muted">en {editLang.toUpperCase()}</span>
              <div className="a-tabs-inline" title="Ancho de la vista previa">
                <button aria-current={!phone} onClick={() => setPhone(false)}>Compu</button>
                <button aria-current={phone} onClick={() => setPhone(true)}>iPhone</button>
              </div>
            </div>
            {preview && preview.lang !== editLang && (
              <p className="a-muted">Ojo: a {preview.name.split(" ")[0]} le llega en {preview.lang.toUpperCase()}.</p>
            )}
            {rendered ? (
              <>
                <p className="a-subject"><span className="a-muted">Asunto:</span> {rendered.subject}</p>
                {WITH_INVITE.includes(kind) && (
                  <p className="a-muted">
                    {kind === "speaker_hold"
                      ? "Llega como invitación de calendario (Sí / No / Tal vez), con la fecha, la ciudad y los WhatsApp. Sin dirección."
                      : kind === "student_day"
                        ? "A quienes confirmaron, les actualiza la invitación del calendario con la dirección."
                        : "Actualiza la invitación que ya tienen en el calendario: ahora con la dirección."}
                    {" "}Sus respuestas llegan al correo de Sobremesa.
                  </p>
                )}
                <iframe title="Vista previa del correo" srcDoc={rendered.html} sandbox="allow-popups allow-popups-to-escape-sandbox"
                  style={phone ? { width: 390, maxWidth: "100%", alignSelf: "center" } : undefined} />
              </>
            ) : (
              <p className="a-muted">Sin vista previa todavía.</p>
            )}
          </div>
        </div>

        <div className="a-row a-composer-actions">
          <button
            className="a-link"
            disabled={busy || chosen.length === 0}
            title="Si ya lo mandaste por fuera (por ejemplo desde Gmail), para que deje de aparecer como pendiente."
            onClick={() =>
              window.confirm(`¿Marcar como enviado a ${chosen.length} persona(s) sin mandar nada?`) &&
              db.markSent(event.id, kind, audienceOf(kind) === "speakers" ? "speaker_id" : "student_id",
                chosen.flatMap((r) => (r.email ? [{ id: r.id, email: r.email }] : [])), admin).then((ok) => ok && onClose())
            }
          >
            Ya lo mandé por fuera
          </button>
          <button className="a-btn" disabled={busy || !preview} onClick={() => send(true)}>Enviarme una prueba ({editLang.toUpperCase()})</button>
          <button className="a-btn primary" disabled={busy || chosen.length === 0} onClick={() => send(false)}>
            {busy ? "Enviando…" : `Enviar a ${chosen.length}`}
          </button>
        </div>
      </div>
    </div>
  );
}
