"use client";

import { useState } from "react";
import { useLang } from "../LangProvider";
import { FormPage, Honeypot, SubmitRow, useSubmit } from "./kit";

/** One tap gives the seat back; the founders hear about it and it leaves their calendar. */
export function CancelSeat({ code, firstName, number, open }: { code: string; firstName: string; number: number; open: boolean }) {
  const { t } = useLang();
  const { state, formError, submit } = useSubmit("/api/cancel");
  const [website, setWebsite] = useState("");
  const title = `${t.ccTitle} · No. ${number}`;
  const lede = `${firstName}, ${t.ccLede.charAt(0).toLowerCase()}${t.ccLede.slice(1)}`;

  if (!open) return <FormPage title={title} lede={lede}><p className="done body">{t.ccAlready}</p></FormPage>;
  if (state === "done") return <FormPage title={title} lede={lede}><p className="done body">{t.ccDone}</p></FormPage>;
  return (
    <FormPage title={title} lede={lede}>
      <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); submit({ code, website }); }}>
        <Honeypot value={website} onChange={setWebsite} />
        <SubmitRow state={state} formError={formError === t.errorDuplicate ? t.ccAlready : formError} label={t.ccButton} />
      </form>
    </FormPage>
  );
}
