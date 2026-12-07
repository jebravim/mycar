"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { preparePhotoAsJpeg } from "@/lib/car-photo";
import { communityDiscussionUrl, maxCommunityPhotoBytes } from "@/lib/community";
import type { PublishingIdentity } from "./community-identities";
import { LocalizedError } from "./localized-error";

type Update = { id: string; body: string; hasPhoto: boolean; createdAt: string; postId: string | null;
  partName: string | null; serviceTitle: string | null };
type Diary = { project: { id: string; title: string } | null; updates: Update[]; next: string | null };
type Option = { id: string; label: string };
type DiaryProps = { vehicle: string | null; identity: PublishingIdentity; parts: Option[]; services: Option[] };
const day = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeZone: "America/Sao_Paulo" });

async function diaryRequest(query = "", init?: RequestInit) {
  const response = await fetch("/api/projects" + query, { cache: "no-store", headers: { "Content-Type": "application/json" }, ...init });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Não foi possível carregar o projeto.");
  return result;
}

export function ProjectDiary(props: DiaryProps) {
  const [open, setOpen] = useState(false);
  return <details className="panel project-diary" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Diário de projeto</summary>
    {open && <DiaryContent {...props}/>}
  </details>;
}

function DiaryContent({ vehicle, identity, parts, services }: DiaryProps) {
  const [diary, setDiary] = useState<Diary>();
  const [editingTitle, setEditingTitle] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [partId, setPartId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [photo, setPhoto] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [publishing, setPublishing] = useState<string>();
  const [shareVehicle, setShareVehicle] = useState(false);
  const [error, setError] = useState("");
  const draftId = useRef<string | null>(null);

  function showError(failure: unknown) { setError(failure instanceof Error ? failure.message : "Não foi possível concluir a ação."); }

  useEffect(() => {
    const controller = new AbortController();
    diaryRequest("", { signal: controller.signal }).then(setDiary).catch(failure => {
      if (!controller.signal.aborted) showError(failure);
    });
    return () => controller.abort();
  }, []);

  async function run(operation: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await operation(); } catch (failure) { showError(failure); } finally { setBusy(false); }
  }

  const post = (value: object) => diaryRequest("", { method: "POST", body: JSON.stringify(value) });
  function submitTitle(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const project = await post({ action: "title", title });
      setDiary(current => ({ updates: [], next: null, ...current, project }));
      setEditingTitle(false);
    });
  }
  function addUpdate(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      draftId.current ??= crypto.randomUUID();
      await post({ action: "update", id: draftId.current, body, partId, serviceId, photo: photo.split(",")[1] });
      draftId.current = null;
      setBody(""); setPhoto(""); setPartId(""); setServiceId("");
      setDiary(await diaryRequest());
    });
  }

  return <div className="project-diary-content">
    {error && <p className="community-error" role="alert"><LocalizedError message={error}/></p>}
    {!diary && (error ? <button className="ghost-button" disabled={busy} onClick={() => run(async () => setDiary(await diaryRequest()))}>Tentar novamente</button>
      : <p role="status">Carregando projeto…</p>)}
    {diary && (!diary.project || editingTitle ? <form className="community-composer" onSubmit={submitTitle}>
      <label>Nome do projeto<input value={title} onChange={event => setTitle(event.target.value)} required maxLength={90} placeholder="Ex.: Meu carro em dia"/></label>
      <div className="community-head-actions">
        <button className="primary-button" disabled={busy}>{diary.project ? "Salvar nome" : "Criar projeto"}</button>
        {editingTitle && <button type="button" className="ghost-button" onClick={() => setEditingTitle(false)}>Cancelar</button>}
      </div>
    </form> : <>
      <header className="community-head-actions">
        <h3>{diary.project.title}</h3>
        <button type="button" className="ghost-button" onClick={() => { setTitle(diary.project!.title); setEditingTitle(true); }}>Editar nome</button>
      </header>
      <form className="community-composer" onSubmit={addUpdate}>
        <label>O que mudou no carro?<textarea rows={3} value={body} maxLength={1000} onChange={event => setBody(event.target.value)}/></label>
        {parts.length > 0 && <label>Peça da minha lista<select value={partId} onChange={event => setPartId(event.target.value)}>
          <option value="">Sem peça vinculada</option>{parts.map(part => <option key={part.id} value={part.id}>{part.label}</option>)}
        </select></label>}
        {services.length > 0 && <label>Serviço<select value={serviceId} onChange={event => setServiceId(event.target.value)}>
          <option value="">Sem serviço vinculado</option>{services.map(service => <option key={service.id} value={service.id}>{service.label}</option>)}
        </select></label>}
        <label>Foto<input type="file" accept="image/*" disabled={busy || photoBusy} onChange={async event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!file) return;
          setError(""); setPhotoBusy(true);
          try { setPhoto(await preparePhotoAsJpeg(file, maxCommunityPhotoBytes)); }
          catch (failure) { showError(failure); } finally { setPhotoBusy(false); }
        }}/></label>
        {photo && <div className="community-photo-preview"><img src={photo} alt="Prévia da foto"/>
          <button type="button" className="ghost-button" onClick={() => setPhoto("")}>Remover foto</button></div>}
        <button className="primary-button" disabled={busy || photoBusy || !(body.trim() || photo || partId || serviceId)}>
          {photoBusy ? "Preparando foto…" : "Salvar no diário"}
        </button>
      </form>
      <ol className="project-updates">
        {diary.updates.map(update => <li key={update.id}>
          <time dateTime={update.createdAt}>{day.format(new Date(update.createdAt))}</time>
          {update.body && <p>{update.body}</p>}
          {update.hasPhoto && <img className="community-post-photo" loading="lazy" src={`/api/projects?photo=${update.id}`} alt="Foto da atualização"/>}
          {update.partName && <small>Peça vinculada · {update.partName}</small>}
          {update.serviceTitle && <small>Serviço vinculado · {update.serviceTitle}</small>}
          <div className="community-head-actions">
            {update.postId ? <a className="ghost-button" href={communityDiscussionUrl({ postId: update.postId })}>Ver na Comunidade</a>
              : <button type="button" className="ghost-button" disabled={busy} onClick={() => {
                setPublishing(publishing === update.id ? undefined : update.id); setShareVehicle(false);
              }}>Publicar na Comunidade</button>}
            <button type="button" className="ghost-button" disabled={busy} onClick={() => {
              if (window.confirm("Excluir esta atualização do diário e a publicação vinculada, se existir?")) {
                void run(async () => {
                  await diaryRequest(`?id=${update.id}`, { method: "DELETE" });
                  setDiary(await diaryRequest());
                });
              }
            }}>Excluir</button>
          </div>
          {publishing === update.id && <div className="project-publish">
            <p>A Comunidade verá o nome do projeto, o relato e a foto que você adicionou.</p>
            {identity.profile ? <p>Publicando como <strong>{identity.activePage?.name ?? identity.profile.name}</strong>.</p>
              : identity.error ? <div className="community-head-actions" role="status"><LocalizedError message={identity.error}/>
                <button type="button" className="ghost-button" onClick={identity.retry}>Tentar novamente</button>
              </div> : <p role="status">Carregando perfil e página…</p>}
            {vehicle && <label><input type="checkbox" checked={shareVehicle} onChange={event => setShareVehicle(event.target.checked)}/>
              Mostrar modelo do carro</label>}
            <button type="button" className="primary-button" disabled={busy || !identity.profile} onClick={() => run(async () => {
              await post({ action: "publish", id: update.id, shareVehicle, pageId: identity.activePage?.id ?? null });
              setDiary(await diaryRequest()); setPublishing(undefined);
            })}>Confirmar publicação</button>
          </div>}
        </li>)}
      </ol>
      {diary.next && <button type="button" className="ghost-button" disabled={busy} onClick={() => run(async () => {
        const more: Diary = await diaryRequest(`?before=${diary.next}`);
        setDiary({ ...more, updates: [...diary.updates, ...more.updates] });
      })}>Ver atualizações antigas</button>}
    </>)}
  </div>;
}
