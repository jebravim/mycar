"use client";

import { useEffect, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth/client";
import { noticeVersion, termsVersion } from "@/lib/privacy";

async function recordAcceptance(data: object) {
  const response = await fetch("/api/privacy/accept", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error ?? "Não foi possível registrar o aceite. Tente novamente.");
  }
}

export default function AcceptanceForm({ destination, pendingSignup }: { destination: string; pendingSignup: boolean }) {
  const [autoSaving, setAutoSaving] = useState(pendingSignup);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!pendingSignup) return;
    let mounted = true;
    recordAcceptance({ signup: true }).then(() => {
      if (mounted) window.location.replace(destination);
    }).catch(() => {
      if (mounted) setAutoSaving(false);
    });
    return () => { mounted = false; };
  }, [pendingSignup, destination]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await recordAcceptance({
        terms: form.has("terms") ? termsVersion : null,
        notice: form.has("notice") ? noticeVersion : null,
        adult: form.has("terms"),
      });
      window.location.replace(destination);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      const result = await authClient.signOut();
      if (result.error) throw result.error;
      window.location.replace("/");
    } catch {
      setError("Não foi possível sair. Tente novamente.");
      setBusy(false);
    }
  }

  return <main className="legal-page">
    <section className="panel legal-content">
      <h1>Termos de Uso e Privacidade</h1>
      {autoSaving ? <p role="status">Registrando as confirmações do cadastro…</p> : <>
        <p>Leia os documentos para continuar usando o MyCar.</p>
        <form className="legal-form" onSubmit={submit}>
          <label className="legal-choice">
            <input name="terms" type="checkbox" required />
            <span>Aceito os <a href="/termos" target="_blank" rel="noopener">Termos de Uso</a> e declaro ter 18 anos ou mais.</span>
          </label>
          <label className="legal-choice">
            <input name="notice" type="checkbox" required />
            <span>Li o <a href="/privacidade" target="_blank" rel="noopener">Aviso de Privacidade</a>.</span>
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="management-actions">
            <button className="primary-button" disabled={busy}>{busy ? "Aguarde…" : "Confirmar e continuar"}</button>
            <button type="button" className="ghost-button" disabled={busy} onClick={signOut}>Sair da conta</button>
          </div>
        </form>
      </>}
      <p><a href="/privacidade/pedidos">Exercer meus direitos de privacidade</a></p>
    </section>
  </main>;
}
