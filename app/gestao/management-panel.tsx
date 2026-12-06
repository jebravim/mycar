
"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { startAuthentication, startRegistration, browserSupportsWebAuthn } from "@simplewebauthn/browser";
import PrivacyQueue from "./privacy-queue";

const labels: Record<string, string> = {
  warn: "Advertir", suspend: "Suspender na Comunidade", "lift-suspension": "Encerrar suspensão",
  ban: "Banir conta", unban: "Reativar conta", hide: "Ocultar conteúdo", restore: "Restaurar conteúdo", resolve: "Resolver denúncia",
  invite: "Convidar moderador", "remove-moderator": "Remover da equipe",
};

type Report = {
  id: string; targetType: "post" | "comment"; targetId: string; userId: string; author: string;
  body: string | null; reason: string; createdAt: string; resolvedAt: string | null; hidden: boolean;
};
type Account = {
  id: string; name: string; email: string | null; role: "owner" | "moderator" | null;
  verified: boolean; banned: boolean; suspendedUntil: string | null;
};
type Audit = { id: string; actor: string; target: string; action: string; reason: string; createdAt: string; expiresAt: string | null };
type Dashboard = { reports: Report[]; accounts: Account[]; audit: Audit[]; auditNext: string | null };
type Target = { action: string; targetType: "account" | "post" | "comment" | "report"; id: string; name: string };
type View = "reports" | "accounts" | "audit" | "privacy";

const date = (value: string) => new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

class ManagementError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

async function managementRequest(path: string, data?: object) {
  const options: RequestInit = data
    ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }
    : { cache: "no-store" };
  const response = await fetch(path, options);
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new ManagementError(result?.error ?? "Não foi possível acessar a Gestão.", result?.code);
  return result;
}

export default function ManagementPanel({ displayName, owner, registered, initialUnlocked, origin }: {
  displayName: string; owner: boolean; registered: boolean; initialUnlocked: boolean; origin: string;
}) {
  const [hasKey, setHasKey] = useState(registered);
  const [unlocked, setUnlocked] = useState(initialUnlocked);
  const [setupCode, setSetupCode] = useState("");
  const [invitation, setInvitation] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [reportUser, setReportUser] = useState("");
  const [auditBefore, setAuditBefore] = useState("");
  const [revision, setRevision] = useState(0);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [view, setView] = useState<View>("reports");
  const [target, setTarget] = useState<Target | null>(null);
  const actionDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!unlocked) return;
    let active = true;
    const params = new URLSearchParams(reportUser ? { user: reportUser } : { q: search });
    if (auditBefore) params.set("auditBefore", auditBefore);
    managementRequest("/api/gestao?" + params).then(result => {
      if (active) setDashboard(result);
    }).catch(err => {
      if (!active) return;
      if (err instanceof ManagementError && err.code === "PASSKEY_REQUIRED") {
        setUnlocked(false);
        setDashboard(null);
        setInvitation("");
      }
      setError(err instanceof Error ? err.message : "Não foi possível carregar o painel.");
    });
    return () => { active = false; };
  }, [unlocked, search, reportUser, auditBefore, revision]);

  function openAction(value: Target) {
    setStatus("");
    setError("");
    setInvitation("");
    setTarget(value);
    actionDialog.current?.showModal();
  }

  async function passkey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setStatus("");
    if (window.location.origin !== origin) {
      setError("Abra a Gestão pelo endereço oficial do MyCar para usar sua chave.");
      return;
    }
    if (!browserSupportsWebAuthn()) {
      setError("Abra o MyCar em um navegador que aceite chaves de acesso, como Safari ou Chrome.");
      return;
    }
    setBusy(true);
    const purpose = hasKey ? "authenticate" : "register";
    const code = hasKey ? undefined : setupCode.trim();
    try {
      const optionsJSON = await managementRequest("/api/gestao/passkey", { purpose, step: "options", code });
      const response = hasKey ? await startAuthentication({ optionsJSON }) : await startRegistration({ optionsJSON });
      await managementRequest("/api/gestao/passkey", { purpose, step: "verify", response, code });
      if (hasKey) {
        setUnlocked(true);
      } else {
        setHasKey(true);
        setSetupCode("");
        setStatus("Chave cadastrada. Confirme-a para abrir o painel.");
      }
    } catch (err) {
      setError(err instanceof ManagementError ? err.message : "A confirmação da chave foi interrompida. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target) return;
    setBusy(true);
    setError("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const result = await managementRequest("/api/gestao", {
        ...target, reason: form.get("reason"), days: Number(form.get("days")),
      });
      setStatus(target.action === "invite" ? "Convite criado." : "Ação registrada.");
      if (result.code) setInvitation(result.code);
      formElement.reset();
      actionDialog.current?.close();
      setRevision(value => value + 1);
    } catch (err) {
      if (err instanceof ManagementError && err.code === "PASSKEY_REQUIRED") {
        actionDialog.current?.close();
        setUnlocked(false);
        setDashboard(null);
      }
      setError(err instanceof Error ? err.message : "Não foi possível aplicar a ação.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="management-page">
    <header className="management-header">
      <div><h1>Gestão do MyCar</h1><p>{displayName} · {owner ? "Dono" : "Moderador"}</p></div>
      <a className="ghost-button" href="/dashboard?view=garagem">Voltar à Garagem</a>
    </header>
    {error && <p className="form-error" role="alert">{error}</p>}
    {status && <p role="status">{status}</p>}
    {!unlocked ? <form className="panel management-unlock" onSubmit={passkey}>
      <h2>{hasKey ? "Confirme sua chave de acesso" : "Cadastre sua chave de acesso"}</h2>
      <p>{hasKey ? "Use a biometria, o PIN ou sua chave de segurança." : "Use o código de configuração recebido da gestão."}</p>
      {!hasKey && <label>Código de configuração<input type="password" value={setupCode} autoComplete="off"
        onChange={event => setSetupCode(event.target.value)} pattern="[A-Za-z0-9_-]{32}" required /></label>}
      <button className="primary-button" disabled={busy}>{busy ? "Aguarde…" : hasKey ? "Desbloquear painel" : "Cadastrar chave"}</button>
      <a href={origin + "/gestao"} className="ghost-button">Abrir no endereço oficial</a>
    </form> : <>
      <nav aria-label="Seções da gestão" className="management-tabs">
        <button type="button" className="ghost-button" aria-pressed={view === "reports"} onClick={() => setView("reports")}>Denúncias</button>
        <button type="button" className="ghost-button" aria-pressed={view === "accounts"} onClick={() => setView("accounts")}>Contas</button>
        {owner && <>
          <button type="button" className="ghost-button" aria-pressed={view === "audit"} onClick={() => setView("audit")}>Histórico</button>
          <button type="button" className="ghost-button" aria-pressed={view === "privacy"} onClick={() => setView("privacy")}>Privacidade</button>
        </>}
      </nav>
      {invitation && <section className="panel management-item">
        <h2>Código de configuração</h2>
        <p>Entregue este código pessoalmente ao moderador. Ele vale por 24 horas e só pode ser usado uma vez.</p>
        <label>Código de configuração<input value={invitation} readOnly onFocus={event => event.currentTarget.select()} /></label>
        <button type="button" className="ghost-button" onClick={() => setInvitation("")}>Ocultar código</button>
      </section>}
      {dashboard === null && !error && <p role="status">Carregando…</p>}
      {view === "reports" && dashboard && <section aria-label="Denúncias" className="management-list">
        {dashboard.reports.length === 0 && <p>Nenhuma denúncia na fila.</p>}
        {dashboard.reports.map(report => <article key={report.id} className="panel management-item">
          <h2>{report.targetType === "post" ? "Publicação" : "Comentário"} de {report.author}</h2>
          <p><strong>Motivo da denúncia</strong> {report.reason}</p>
          <p>{report.body ?? "Conteúdo removido"}</p>
          <p>{date(report.createdAt)} · {report.resolvedAt ? "Resolvida" : "Em análise"}{report.hidden ? " · Conteúdo oculto" : ""}</p>
          <div className="management-actions">
            {report.body !== null && <button type="button" className="ghost-button" onClick={() => openAction({
              action: report.hidden ? "restore" : "hide", targetType: report.targetType, id: report.targetId, name: report.author,
            })}>{report.hidden ? "Restaurar conteúdo" : "Ocultar conteúdo"}</button>}
            {!report.resolvedAt && <button type="button" className="ghost-button" onClick={() => openAction({
              action: "resolve", targetType: "report", id: report.id, name: report.author,
            })}>Resolver denúncia</button>}
            <button type="button" className="ghost-button" onClick={() => { setView("accounts"); setQuery(report.author); setReportUser(report.userId); }}>Ver conta</button>
          </div>
        </article>)}
      </section>}
      {view === "accounts" && <section aria-label="Contas" className="management-list">
        <form className="management-search" onSubmit={event => { event.preventDefault(); setReportUser(""); setSearch(query.trim()); setRevision(value => value + 1); }}>
          <label>{owner ? "Buscar por nome ou e-mail" : "Buscar por nome"}<input value={query} maxLength={160} onChange={event => setQuery(event.target.value)} /></label>
          <button className="ghost-button">Buscar</button>
        </form>
        {dashboard?.accounts.length === 0 && <p>Nenhuma conta encontrada.</p>}
        {dashboard?.accounts.map(account => {
          const actions = account.role === "owner" ? []
            : account.role === "moderator" ? (owner ? ["remove-moderator"] : [])
            : account.banned ? (owner ? ["unban"] : [])
            : ["warn", account.suspendedUntil ? "lift-suspension" : "suspend", ...(owner ? ["ban", "invite"] : [])];
          return <article key={account.id} className="panel management-item">
            <h2>{account.name}</h2>
            {account.email && <p>{account.email} · {account.verified ? "E-mail confirmado" : "E-mail pendente"}</p>}
            {account.role && <p>{account.role === "owner" ? "Dono" : "Moderador"}</p>}
            {account.banned && <p>Conta banida</p>}
            {account.suspendedUntil && <p>Comunidade suspensa até {date(account.suspendedUntil)}</p>}
            <div className="management-actions">{actions.map(action => <button type="button" key={action} className="ghost-button"
              onClick={() => openAction({ action, targetType: "account", id: account.id, name: account.name })}>{labels[action]}</button>)}</div>
          </article>;
        })}
      </section>}
      {owner && view === "privacy" && <PrivacyQueue />}
      {owner && view === "audit" && dashboard && <section aria-label="Histórico de moderação" className="management-list">
        {auditBefore && <button type="button" className="ghost-button" onClick={() => setAuditBefore("")}>Voltar às ações mais recentes</button>}
        {dashboard.audit.length === 0 && <p>Nenhuma ação registrada.</p>}
        {dashboard.audit.map(event => <article key={event.id} className="panel management-item">
          <h2>{labels[event.action] ?? event.action}</h2>
          <p>{event.actor} → {event.target}</p>
          <p>{event.reason}</p>
          <p>{date(event.createdAt)}{event.expiresAt ? " · Até " + date(event.expiresAt) : ""}</p>
        </article>)}
        {dashboard.auditNext && <button type="button" className="ghost-button" onClick={() => setAuditBefore(dashboard.auditNext ?? "")}>Ver ações anteriores</button>}
      </section>}
    </>}
    <dialog className="management-dialog" ref={actionDialog} onClose={() => setTarget(null)}>
      {target && <form className="management-item" onSubmit={apply}>
        <h2>{labels[target.action]}</h2>
        <p>{target.name}</p>
        {target.action === "ban" && <p>A conta perderá o acesso ao MyCar e as sessões atuais serão encerradas no app.</p>}
        {target.action === "suspend" && <label>Duração da suspensão em dias<input name="days" type="number" min={1} max={90} defaultValue={7} required /></label>}
        <label>Motivo<textarea name="reason" rows={3} minLength={3} maxLength={300} required /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="management-actions">
          <button type="button" className="ghost-button" onClick={() => actionDialog.current?.close()} disabled={busy}>Cancelar</button>
          <button className="primary-button" disabled={busy}>{busy ? "Salvando…" : "Confirmar ação"}</button>
        </div>
      </form>}
    </dialog>
  </main>;
}
