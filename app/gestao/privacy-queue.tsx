"use client";

import { LocalizedError } from "@/app/localized-error";

import { useEffect, useState, type FormEvent } from "react";
import { privacyRequestKinds, privacyRequestStatuses, type PrivacyRequest } from "@/lib/privacy";

type ManagedRequest = PrivacyRequest & { name: string | null; email: string | null };
const date = (value: string) => new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

async function privacyQueueRequest(url: string, data?: object) {
  const response = await fetch(url, data ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  } : { cache: "no-store" });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    if (result?.code === "PASSKEY_REQUIRED") window.location.reload();
    throw new Error(result?.error ?? "Não foi possível acessar os pedidos de privacidade.");
  }
  return result;
}

export default function PrivacyQueue() {
  const [closed, setClosed] = useState(false);
  const [requests, setRequests] = useState<ManagedRequest[] | null>(null);
  const [editing, setEditing] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    privacyQueueRequest("/api/gestao/privacidade" + (closed ? "?status=completed" : "")).then(result => {
      if (active) setRequests(result.requests);
    }).catch(failure => {
      if (active) setError(failure instanceof Error ? failure.message : "Não foi possível consultar os pedidos.");
    });
    return () => { active = false; };
  }, [closed, revision]);

  function showClosed(value: boolean) {
    if (closed === value) return;
    setClosed(value);
    setRequests(null);
    setEditing("");
    setError("");
    setNotice("");
  }

  async function update(id: string, status: "in_progress" | "completed", response?: FormDataEntryValue | null) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await privacyQueueRequest("/api/gestao/privacidade", { id, status, response });
      setEditing("");
      setNotice(status === "completed" ? "Resposta registrada e disponível para o titular." : "Pedido marcado como em análise.");
      setRevision(value => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível atualizar o pedido.");
    } finally {
      setBusy(false);
    }
  }

  function reply(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    void update(id, "completed", new FormData(event.currentTarget).get("response"));
  }

  return <section className="management-list" aria-label="Pedidos de privacidade">
    <div className="management-actions">
      <button type="button" className="ghost-button" aria-pressed={!closed} onClick={() => showClosed(false)}>Abertos</button>
      <button type="button" className="ghost-button" aria-pressed={closed} onClick={() => showClosed(true)}>Respondidos</button>
      <button type="button" className="ghost-button" onClick={() => { setError(""); setRevision(value => value + 1); }}>Atualizar</button>
    </div>
    {error && <p className="form-error" role="alert"><LocalizedError message={error} /></p>}
    {notice && <p role="status">{notice}</p>}
    {requests === null && !error && <p role="status">Carregando…</p>}
    {requests?.length === 0 && <p>Nenhum pedido {closed ? "respondido" : "em aberto"}.</p>}
    {requests?.map(item => <article className="panel management-item" key={item.id}>
      <h2>{privacyRequestKinds[item.kind]}</h2>
      <p>{item.name ?? "Conta removida"}{item.email && " · " + item.email}</p>
      <p>{privacyRequestStatuses[item.status]} · Recebido em {date(item.createdAt)}</p>
      <p className="legal-protocol">Protocolo {item.id}</p>
      {item.detail && <p className="legal-request-text">{item.detail}</p>}
      {item.status === "completed" && <p className="legal-request-text">{item.response}</p>}
      {item.status !== "completed" && <div className="management-actions">
        {item.status === "pending" && <button type="button" className="ghost-button" disabled={busy}
          onClick={() => update(item.id, "in_progress")}>Marcar em análise</button>}
        <button type="button" className="ghost-button" aria-expanded={editing === item.id}
          onClick={() => setEditing(current => current === item.id ? "" : item.id)}>Responder</button>
      </div>}
      {editing === item.id && <form className="legal-form" onSubmit={event => reply(event, item.id)}>
        <label>Resposta ao titular<textarea name="response" rows={4} minLength={3} maxLength={2000} required /></label>
        <p>Descreva as providências concluídas ou o motivo pelo qual o pedido não pôde ser atendido.</p>
        <button className="primary-button" disabled={busy}>{busy ? "Registrando…" : "Registrar resposta e encerrar"}</button>
      </form>}
    </article>)}
  </section>;
}
