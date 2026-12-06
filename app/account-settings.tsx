
"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth/client";
import { appErrorText } from "@/lib/app-errors";
import { useErrorLanguage } from "./use-error-language";

export function AccountSettings({ verified, staff }: { verified: boolean; staff: boolean }) {
  const language = useErrorLanguage();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function revokeOtherSessions() {
    setBusy(true);
    setMessage("");
    try {
      const result = await authClient.revokeOtherSessions();
      if (result.error) throw result.error;
      setMessage("Sessões encerradas nos outros aparelhos.");
    } catch {
      setMessage(appErrorText("Não foi possível encerrar as sessões. Tente novamente.", language));
    } finally {
      setBusy(false);
    }
  }

  return <div className="account-settings">
    {!verified && <a className="ghost-button" href="/?view=confirmar-email">Confirmar e-mail</a>}
    <button type="button" className="ghost-button" disabled={busy} onClick={revokeOtherSessions}>
      {busy ? "Encerrando sessões…" : "Encerrar sessões em outros aparelhos"}
    </button>
    <a className="ghost-button" href="/privacidade/pedidos">Meus dados e privacidade</a>
    {staff && <a className="ghost-button" href="/gestao">Gestão do MyCar</a>}
    {message && <p role="status">{message}</p>}
  </div>;
}
