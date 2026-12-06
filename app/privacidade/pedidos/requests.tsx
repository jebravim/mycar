"use client";

import { LocalizedError } from "@/app/localized-error";

import { useEffect, useState, type FormEvent } from "react";
import { privacyRequestKinds, privacyRequestStatuses, type PrivacyRequest } from "@/lib/privacy";

const date = (value: string) => new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

export default function PrivacyRequests() {
  const [requests, setRequests] = useState<PrivacyRequest[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/privacy/requests", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) setRequests(result.requests);
      } catch {
        if (!controller.signal.aborted) setError("Não foi possível consultar os pedidos. Tente novamente.");
      }
    }
    void load();
    return () => controller.abort();
  }, [revision]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const response = await fetch("/api/privacy/requests", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: fields.get("kind"), detail: fields.get("detail") }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Não foi possível enviar o pedido.");
      form.reset();
      setNotice("Pedido recebido. Você pode acompanhar a resposta nesta página.");
      setRevision(value => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível enviar o pedido.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <section className="panel legal-content">
      <h2>Fazer um pedido</h2>
      <form className="legal-form" onSubmit={submit}>
        <label>O que você quer solicitar?
          <select name="kind" defaultValue="" required>
            <option value="" disabled>Escolha uma opção</option>
            {Object.entries(privacyRequestKinds).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
          </select>
        </label>
        <label>Detalhes do pedido (opcional)
          <textarea name="detail" rows={4} maxLength={1200} aria-describedby="privacy-detail" />
        </label>
        <p id="privacy-detail">Você pode dizer quais dados quer corrigir ou excluir. Evite incluir senhas e documentos completos.</p>
        <button className="primary-button" disabled={busy}>{busy ? "Enviando…" : "Enviar pedido"}</button>
        {error && <p className="form-error" role="alert"><LocalizedError message={error} /></p>}
        {notice && <p role="status">{notice}</p>}
      </form>
    </section>
    <section className="panel legal-content">
      <h2>Últimas solicitações</h2>
      <button type="button" className="ghost-button" onClick={() => { setError(""); setRevision(value => value + 1); }}>Atualizar pedidos</button>
      {requests === null && !error && <p role="status">Carregando…</p>}
      {requests?.length === 0 && <p>Você ainda não fez nenhum pedido de privacidade.</p>}
      {requests?.map(request => <article className="legal-request" key={request.id}>
        <h3>{privacyRequestKinds[request.kind]}</h3>
        <p>{privacyRequestStatuses[request.status]} · {date(request.updatedAt)}</p>
        <p className="legal-protocol">Protocolo {request.id}</p>
        {request.detail && <p className="legal-request-text">{request.detail}</p>}
        {request.response && <><h4>Resposta da equipe</h4><p className="legal-request-text">{request.response}</p></>}
      </article>)}
    </section>
  </>;
}
