"use client";

import { useState } from "react";
import { RSVP_LABEL } from "@/lib/admin/columns";
import type { AdminData } from "@/lib/admin/types";

/**
 * Everything that reached hola@sobremesadinners.com, newest first. Each one was also
 * forwarded to both founders; calendar answers are marked and already applied to the dinner.
 */
export function Inbox({ data }: { data: AdminData }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!data.inbox.length) {
    return <p className="a-muted">Todavía no llega nada a hola@sobremesadinners.com.</p>;
  }
  return (
    <ul className="a-list">
      {data.inbox.map((m) => {
        const event = m.event_id ? data.events.find((e) => e.id === m.event_id) : null;
        return (
          <li key={m.id} style={{ display: "block" }}>
            <div className="a-row" style={{ justifyContent: "space-between" }}>
              <button className="a-link" style={{ textAlign: "left" }} onClick={() => setOpen(open === m.id ? null : m.id)}>
                <strong>{m.subject || "(sin asunto)"}</strong>
                <span className="a-muted"> · {m.from_name ? `${m.from_name} <${m.from_email}>` : m.from_email}</span>
              </button>
              <span className="a-row">
                {m.rsvp && <span className={`a-tag ${m.rsvp === "declined" ? "a-tag-warn" : ""}`}>{RSVP_LABEL[m.rsvp]}{event ? ` · No. ${event.number}` : ""}</span>}
                {!m.forwarded && <span className="a-tag">no se reenvió</span>}
                <span className="a-muted">
                  {new Date(m.received_at).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                </span>
              </span>
            </div>
            {open === m.id && (
              m.html_body
                ? <iframe title={m.subject} srcDoc={m.html_body} sandbox="allow-popups allow-popups-to-escape-sandbox"
                    style={{ width: "100%", height: 480, border: "1px solid var(--a-line)", borderRadius: 8, background: "#fff", marginTop: 8 }} />
                : <pre className="a-essay" style={{ whiteSpace: "pre-wrap" }}>{m.text_body ?? ""}</pre>
            )}
          </li>
        );
      })}
    </ul>
  );
}
