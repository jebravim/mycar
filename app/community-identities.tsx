"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { LocalizedError } from "@/app/localized-error";
import {
  identityCategoryLabel, identityLabels, pageCategories, professionalCategories,
  type CommunityAuthorInfo, type CommunityPageIdentity, type CommunityProfile, type IdentityCategory, type IdentityDetails, type IdentityMode,
} from "@/lib/community-identities";

type IdentityDraft = IdentityDetails & { mode: IdentityMode };

export function CommunityIdentitySettings({ profile, page, saveProfile, savePage }: {
  profile: CommunityProfile;
  page: CommunityPageIdentity | null;
  saveProfile: (draft: CommunityProfile) => Promise<void>;
  savePage: (draft: IdentityDetails) => Promise<void>;
}) {
  const [selected, setSelected] = useState<"profile" | "page">("profile");
  return <section className="panel community-identity-settings" aria-label="Perfil e página">
    <div className="management-actions identity-picker" role="group" aria-label="Identidade para editar">
      <button type="button" className="ghost-button" aria-pressed={selected === "profile"} onClick={() => setSelected("profile")}>Meu perfil</button>
      <button type="button" className="ghost-button" aria-pressed={selected === "page"} onClick={() => setSelected("page")}>Minha página</button>
    </div>
    {selected === "profile" ? <IdentityForm key="profile" heading="Editar meu perfil" initial={profile}
      onSave={draft => saveProfile({ ...draft, mode: draft.mode === "professional" ? "professional" : "personal" })} /> : (
      <IdentityForm key="page" heading={page ? "Editar minha página" : "Criar uma página"} onSave={savePage}
        initial={page ? { ...page, mode: "page" } : { name: "", mode: "page", bio: "", city: "", category: null, contactUrl: null }} />
    )}
  </section>;
}

function IdentityForm({ heading, initial, onSave }: {
  heading: string;
  initial: IdentityDraft;
  onSave: (draft: IdentityDraft) => Promise<void>;
}) {
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isPage = initial.mode === "page";
  const categories = isPage ? pageCategories : professionalCategories;
  const showsContact = draft.mode !== "personal";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await onSave(showsContact ? draft : { ...draft, category: null, contactUrl: null });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível salvar as alterações.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="community-identity-form" onSubmit={save}>
    <h2>{heading}</h2>
    {!isPage && <label>Tipo de perfil
      <select value={draft.mode} onChange={event => {
        const mode = event.target.value === "professional" ? "professional" : "personal";
        setDraft(value => ({ ...value, mode }));
      }}>
        <option value="personal">Perfil pessoal</option>
        <option value="professional">Perfil profissional</option>
      </select>
    </label>}
    <label>{isPage ? "Nome da página" : "Nome público"}<input value={draft.name} maxLength={60} required
      onChange={event => setDraft(value => ({ ...value, name: event.target.value }))} /></label>
    {showsContact && <label>Categoria
      <select value={draft.category ?? ""} onChange={event => {
        const category = event.target.value as IdentityCategory | "";
        setDraft(value => ({ ...value, category: category || null }));
      }}>
        <option value="">Selecione uma categoria</option>
        {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>}
    <label>Apresentação (opcional)<textarea rows={3} maxLength={240} value={draft.bio}
      onChange={event => setDraft(value => ({ ...value, bio: event.target.value }))} /></label>
    <label>Cidade (opcional)<input maxLength={80} value={draft.city}
      onChange={event => setDraft(value => ({ ...value, city: event.target.value }))} /></label>
    {showsContact && <label>Link público de contato (opcional)<input type="url" maxLength={1000} value={draft.contactUrl ?? ""}
      onChange={event => setDraft(value => ({ ...value, contactUrl: event.target.value || null }))} /></label>}
    <p className="community-identity-note">Essas informações podem ser vistas por outras pessoas na Comunidade.</p>
    {error && <p className="community-error" role="alert"><LocalizedError message={error} /></p>}
    <button type="submit" className="primary-button" disabled={busy || !draft.name.trim()}>
      {busy ? "Salvando…" : isPage && !initial.name ? "Criar página" : "Salvar"}
    </button>
  </form>;
}

export function CommunityAuthorCard({ name, info }: { name: string; info: CommunityAuthorInfo }) {
  const details = useRef<HTMLDialogElement>(null);
  const title = useId();
  const category = identityCategoryLabel(info.mode, info.category);
  return <>
    <button type="button" className="community-author-name" aria-haspopup="dialog" onClick={() => details.current?.showModal()}>
      {name}
    </button>
    <dialog className="management-dialog" aria-labelledby={title} ref={details}>
      <div className="management-item">
        <div className="identity-dialog-header">
          <h2 id={title}>{name}</h2>
          <button type="button" className="ghost-button dialog-close" aria-label="Fechar"
            onClick={() => details.current?.close()}>×</button>
        </div>
        <p>{identityLabels[info.mode]}{category && " · " + category}</p>
        {info.city && <p>{info.city}</p>}
        {info.bio && <p className="community-identity-bio">{info.bio}</p>}
        {info.contactUrl && <a href={info.contactUrl} target="_blank" rel="nofollow ugc noopener noreferrer">Abrir contato público ↗</a>}
      </div>
    </dialog>
  </>;
}
