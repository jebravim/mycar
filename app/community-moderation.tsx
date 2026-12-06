
"use client";

import { LocalizedError } from "@/app/localized-error";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { reportCategories } from "@/lib/moderation-reports";

type Alert = { id: string; action: "warn" | "suspend"; reason: string; createdAt: string; expiresAt: string | null };
type ModerationStatus = { alerts: Alert[]; suspendedUntil: string | null };

export function CommunityModerationStatus({ active }: { active: boolean }) {
  const [info, setInfo] = useState<ModerationStatus | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    async function refresh() {
      if (document.hidden) return;
      try {
        const response = await fetch("/api/community/moderation-status", { signal: controller.signal, cache: "no-store" });
        if (response.ok) {
          const data = await response.json();
          if (!controller.signal.aborted) setInfo(data);
        }
      } catch {
        // A transient connection issue is retried on focus or on the next refresh.
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [active]);

  async function markSeen(id: string) {
    setError("");
    try {
      const response = await fetch("/api/community/moderation-status", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
      });
      if (!response.ok) throw new Error();
      setInfo(current => current && { ...current, alerts: current.alerts.filter(alert => alert.id !== id) });
    } catch {
      setError("Não foi possível dispensar o aviso. Tente novamente.");
    }
  }

  if (!info?.suspendedUntil && !info?.alerts.length) return null;
  const date = (value: string) => new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  return <section className="panel community-moderation" aria-label="Avisos da moderação">
    {info.suspendedUntil && <p>Suas interações na Comunidade estão suspensas até <b>{date(info.suspendedUntil)}</b>.</p>}
    {info.alerts.map(alert => <div key={alert.id}>
      <strong>{alert.action === "warn" ? "Advertência da moderação" : "Suspensão da Comunidade"}</strong>
      <p>{alert.reason}</p>
      <button type="button" className="ghost-button" onClick={() => markSeen(alert.id)}>Marcar como lido</button>
    </div>)}
    {error && <p className="form-error" role="alert"><LocalizedError message={error} /></p>}
  </section>;
}

export function ReportContent({ type, id }: { type: "post" | "comment"; id: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function report(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/community/reports", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, id, category: fields.get("category"), reason: fields.get("reason") }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Não foi possível enviar a denúncia.");
      setSent(true);
      form.reset();
      dialog.current?.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível enviar a denúncia. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    {sent ? <small role="status">Denúncia enviada</small> : <button type="button" className="ghost-button community-report"
      onClick={() => { setError(""); dialog.current?.showModal(); }}>Denunciar</button>}
    <dialog ref={dialog} className="management-dialog">
      <form className="management-item" onSubmit={report}>
        <h2>{type === "post" ? "Denunciar publicação" : "Denunciar comentário"}</h2>
        <label>Tipo de denúncia
          <select name="category" defaultValue="" required>
            <option value="" disabled>Escolha o tipo</option>
            {Object.entries(reportCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>Motivo<textarea name="reason" rows={3} minLength={3} maxLength={300} required /></label>
        {error && <p className="form-error" role="alert"><LocalizedError message={error} /></p>}
        <div className="management-actions">
          <button type="button" className="ghost-button" disabled={busy} onClick={() => dialog.current?.close()}>Cancelar</button>
          <button className="primary-button" disabled={busy}>{busy ? "Enviando…" : "Enviar denúncia"}</button>
        </div>
      </form>
    </dialog>
  </>;
}
