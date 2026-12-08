"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { GarageVisibility, SharedGarage } from "@/lib/garage-visibility";
import { LocalizedError } from "./localized-error";

type PartChoice = { id: string; name: string; owned: boolean };

async function garageRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...options });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error || "Não foi possível acessar a garagem.");
  return result as T;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Não foi possível concluir a ação.";
}

export function GarageVisibilitySettings({ parts }: { parts: PartChoice[] }) {
  const [open, setOpen] = useState(false);
  return <details className="garage-sharing-settings" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Visibilidade da garagem</summary>
    {open && <GarageVisibilityForm parts={parts}/>}
  </details>;
}

function GarageVisibilityForm({ parts }: { parts: PartChoice[] }) {
  const [draft, setDraft] = useState<GarageVisibility>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    garageRequest<GarageVisibility>("/api/garage-visibility", { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setDraft(value); })
      .catch(failure => { if (!controller.signal.aborted) setError(errorMessage(failure)); });
    return () => controller.abort();
  }, [retry]);

  function change(values: Partial<GarageVisibility>) {
    setSaved("");
    setDraft(current => current && { ...current, ...values });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    setBusy(true);
    setError("");
    setSaved("");
    try {
      const result = await garageRequest<GarageVisibility>("/api/garage-visibility", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft),
      });
      setDraft(result);
      setSaved(result.enabled ? "Visibilidade salva." : "Garagem privada.");
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  if (!draft) return error ? <div className="community-head-actions">
    <p role="alert"><LocalizedError message={error}/></p>
    <button type="button" className="ghost-button" onClick={() => { setError(""); setRetry(value => value + 1); }}>Tentar novamente</button>
  </div> : <p role="status">Carregando visibilidade…</p>;

  return <form className="garage-sharing-form" onSubmit={save}>
    <p>Escolha o que outros usuários podem ver ao abrir seu perfil na Comunidade.</p>
    <label><input type="checkbox" checked={draft.enabled} disabled={busy}
      onChange={event => change({ enabled: event.target.checked })}/> Mostrar minha garagem no perfil</label>
    {draft.enabled && <>
      <fieldset disabled={busy}>
        <legend>Meu carro</legend>
        <label><input type="checkbox" checked={draft.showVehicle} onChange={event => change({
          showVehicle: event.target.checked, showPhoto: event.target.checked && draft.showPhoto,
        })}/> Mostrar modelo e ano</label>
        {draft.showVehicle && <label><input type="checkbox" checked={draft.showPhoto}
          onChange={event => change({ showPhoto: event.target.checked })}/> Mostrar a foto do carro</label>}
      </fieldset>
      {parts.length > 0 && <fieldset disabled={busy}>
        <legend>Peças que quero mostrar</legend>
        <div className="garage-sharing-parts">
          {([true, false] as const).map(owned => {
            const items = parts.filter(part => part.owned === owned);
            return items.length > 0 && <div className="garage-sharing-group" key={String(owned)}>
              <strong>{owned ? "Já tenho" : "Quero ter"}</strong>
              {items.map(part => <label key={part.id}>
                <input type="checkbox" checked={draft.partIds.includes(part.id)} onChange={event => change({
                  partIds: event.target.checked ? [...draft.partIds, part.id] : draft.partIds.filter(id => id !== part.id),
                })}/>{part.name}
              </label>)}
            </div>;
          })}
        </div>
      </fieldset>}
    </>}
    {error && <p role="alert" className="form-error"><LocalizedError message={error}/></p>}
    {saved && <p role="status">{saved}</p>}
    <button type="submit" className="primary-button" disabled={busy}>{busy ? "Salvando…" : "Salvar visibilidade"}</button>
  </form>;
}

export function SharedGaragePreview({ postId }: { postId: string }) {
  const url = `/api/community/garage?post=${encodeURIComponent(postId)}`;
  const [garage, setGarage] = useState<SharedGarage | null>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    garageRequest<SharedGarage | null>(url, { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setGarage(value); })
      .catch(failure => { if (!controller.signal.aborted) setError(errorMessage(failure)); });
    return () => controller.abort();
  }, [url, retry]);

  return <section className="shared-garage" aria-label="Garagem">
    <h3>Garagem</h3>
    {error ? <div className="community-head-actions">
      <p role="alert"><LocalizedError message={error}/></p>
      <button type="button" className="ghost-button" onClick={() => { setError(""); setRetry(value => value + 1); }}>Tentar novamente</button>
    </div> : garage === undefined ? <p role="status">Carregando garagem…</p>
      : !garage || !(garage.vehicle || garage.hasPhoto || garage.owned.length || garage.wanted.length)
        ? <p>Nenhum item da garagem foi compartilhado.</p> : <>
          {garage.vehicle && <strong>{garage.vehicle}</strong>}
          {garage.hasPhoto && <img className="shared-garage-photo" alt={garage.vehicle ? `Foto do ${garage.vehicle}` : "Foto do carro"}
            src={`${url}&foto=1`} decoding="async"/>}
          {([["Já tem", garage.owned], ["Quer ter", garage.wanted]] as const).map(([title, items]) => items.length > 0 && (
            <div className="shared-garage-list" key={title}>
              <h4>{title}</h4>
              <ul>{items.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}</ul>
            </div>
          ))}
        </>}
  </section>;
}
