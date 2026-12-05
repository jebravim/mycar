"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { preparePhotoAsJpeg } from "@/lib/car-photo";
import { communityTopics, maxCommunityPhotoBytes, type CommunityAuthorPage, type CommunityComment, type CommunityFollow, type CommunityPage,
  type CommunityPost, type CommunityTopic, type CommunityPartOption, type ReactionKind } from "@/lib/community";

const initialPage = { items: [], next: null };
const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "America/Sao_Paulo" });
const partCurrency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const topicLabel = (id: CommunityTopic) => communityTopics.find(topic => topic.id === id)?.label ?? "Geral";

async function communityApi<T>(path = "", options?: RequestInit): Promise<T> {
  const response = await fetch("/api/community" + path, {
    ...options, headers: { "Content-Type": "application/json" }, cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Não foi possível concluir a ação.");
  return data as T;
}

function dateText(value: string) {
  return dateFormat.format(new Date(value));
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Não foi possível concluir a ação.";
}

function linkName(value: string) {
  return URL.parse(value)?.hostname ?? "Abrir link";
}

export function Community({ vehicle, parts, onPartSaved }: {
  vehicle: string | null; parts: CommunityPartOption[]; onPartSaved: () => void;
}) {
  const [topic, setTopic] = useState<CommunityTopic | "">("");
  const [feed, setFeed] = useState<"all" | "following" | "saved">("all");
  const [composer, setComposer] = useState(false);
  const [pageSettings, setPageSettings] = useState(false);
  const [myPage, setMyPage] = useState<CommunityAuthorPage | null>();
  const [pageError, setPageError] = useState("");
  const [pageRetry, setPageRetry] = useState(0);
  const [showFollowing, setShowFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [followRevision, setFollowRevision] = useState(0);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<CommunityPage<CommunityPost>>(initialPage);
  const [loading, setLoading] = useState(true);
  const [moreBusy, setMoreBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const requestVersion = useRef(0);
  const query = new URLSearchParams({ ...(topic ? { topic } : {}), ...(feed === "all" ? {} : { [feed]: "1" }) }).toString();

  useEffect(() => {
    const controller = new AbortController();
    communityApi<{ page: CommunityAuthorPage | null }>("/pages", { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setMyPage(data.page); })
      .catch(error => { if (!controller.signal.aborted) setPageError(errorText(error)); });
    return () => controller.abort();
  }, [pageRetry]);

  useEffect(() => {
    const controller = new AbortController();
    requestVersion.current++;
    setLoading(true);
    setMoreBusy(false);
    setError("");
    setPage(initialPage);
    communityApi<CommunityPage<CommunityPost>>("?" + query, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setPage(data); })
      .catch(error => { if (!controller.signal.aborted) setError(errorText(error)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { requestVersion.current++; controller.abort(); };
  }, [query, revision]);

  async function showMore() {
    if (!page.next || moreBusy || followBusy) return;
    const version = requestVersion.current;
    const params = new URLSearchParams(query);
    params.set("after", page.next);
    setMoreBusy(true);
    setError("");
    try {
      const result = await communityApi<CommunityPage<CommunityPost>>("?" + params);
      if (version !== requestVersion.current) return;
      setPage(current => ({ items: [...current.items, ...result.items], next: result.next }));
    } catch (error) {
      if (version === requestVersion.current) setError(errorText(error));
    } finally {
      if (version === requestVersion.current) setMoreBusy(false);
    }
  }

  function updatePost(id: string, changes: Partial<CommunityPost>) {
    setPage(current => ({
      ...current,
      items: feed === "saved" && changes.saved === false
        ? current.items.filter(item => item.id !== id)
        : current.items.map(item => item.id === id ? { ...item, ...changes } : item),
    }));
  }

  async function changeFollow(currentId: string | null, post?: CommunityPost) {
    if (followBusy || moreBusy) return;
    const version = requestVersion.current;
    setFollowBusy(true);
    try {
      let nextId: string | null = null;
      if (currentId) {
        await communityApi("/follows?id=" + encodeURIComponent(currentId), { method: "DELETE" });
      } else if (post) {
        const follow = await communityApi<{ id: string }>("/follows", { method: "POST", body: JSON.stringify({ postId: post.id }) });
        nextId = follow.id;
      }
      if (version !== requestVersion.current) {
        setRevision(value => value + 1);
      } else {
        setPage(current => ({
          ...current,
          items: current.items.flatMap(item => {
            const matches = currentId ? item.followId === currentId : item.authorKey === post?.authorKey;
            if (!matches) return [item];
            return feed === "following" && !nextId ? [] : [{ ...item, followId: nextId }];
          }),
        }));
      }
      setFollowRevision(value => value + 1);
    } finally {
      setFollowBusy(false);
    }
  }

  function published() {
    setComposer(false);
    setNotice("Publicação compartilhada com a comunidade.");
    setFeed("all");
    setTopic("");
    setRevision(value => value + 1);
  }

  return <section className="community" aria-label="Comunidade">
    <div className="community-head">
      <p>Converse sobre carros, compartilhe experiências e acompanhe os assuntos que você gosta.</p>
      <div className="community-head-actions">
        <button type="button" className="ghost-button" aria-expanded={pageSettings}
          onClick={() => { setNotice(""); setPageSettings(value => !value); }}>Minha página</button>
        <button type="button" className="primary-button" aria-expanded={composer}
          onClick={() => { setNotice(""); setComposer(value => !value); }}>
          {composer ? "Fechar publicação" : "+ Publicar"}
        </button>
      </div>
    </div>
    <div role="status" className="community-status">{notice}</div>
    {pageSettings && (pageError ? <p className="panel community-error" role="status">{pageError}{" "}
      <button type="button" className="ghost-button" onClick={() => { setPageError(""); setPageRetry(value => value + 1); }}>Tentar novamente</button>
    </p> : myPage === undefined ? <p role="status">Carregando sua página…</p> : <CommunityPageForm page={myPage} onSaved={updated => {
      setMyPage(updated);
      setPageSettings(false);
      setNotice(myPage ? "Nome da página atualizado." : "Página criada. Escolha como quer assinar sua próxima publicação.");
      setPage(current => ({ ...current, items: current.items.map(item =>
        item.authorKey === updated.id ? { ...item, author: updated.name } : item) }));
    }}/>)}
    {composer && <CommunityComposer vehicle={vehicle} parts={parts} authorPage={myPage} onPublished={published}/>}
    <div className="community-filters">
      <div className="community-switch" role="group" aria-label="Publicações">
        <button type="button" aria-pressed={feed === "all"} onClick={() => setFeed("all")}>Feed</button>
        <button type="button" aria-pressed={feed === "following"} onClick={() => setFeed("following")}>Seguindo</button>
        <button type="button" aria-pressed={feed === "saved"} onClick={() => setFeed("saved")}>Salvas</button>
      </div>
      <label>Assunto<select value={topic} onChange={event => setTopic(event.target.value as CommunityTopic | "")}>
        <option value="">Todos os assuntos</option>
        {communityTopics.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select></label>
    </div>
    {feed === "following" && <div className="community-follow-settings">
      <button type="button" className="ghost-button" aria-expanded={showFollowing}
        onClick={() => setShowFollowing(value => !value)}>{showFollowing ? "Fechar lista" : "Gerenciar quem sigo"}</button>
      {showFollowing && <CommunityFollowingList revision={followRevision} busy={followBusy || moreBusy}
        onUnfollow={id => changeFollow(id)}/>}
    </div>}
    {loading && <p className="panel community-empty" role="status">Carregando a comunidade…</p>}
    {error && <p className="panel community-error" role="status">{error}{" "}
      <button type="button" className="ghost-button" onClick={() => page.next ? showMore() : setRevision(value => value + 1)}>Tentar novamente</button>
    </p>}
    {!loading && !error && page.items.length === 0 && <div className="panel community-empty">
      <strong>{feed === "saved" ? "Nenhuma publicação salva"
        : feed === "following" ? "Nenhuma publicação de quem você segue"
        : topic ? "Nenhuma publicação neste assunto" : "Ainda não há publicações"}</strong>
      <p>{feed === "saved" ? "As publicações que você salvar aparecem aqui."
        : feed === "following" ? (topic ? "Escolha outro assunto para ver mais publicações." : "Encontre pessoas e páginas no Feed e toque em Seguir.")
        : topic ? "Escolha outro assunto ou publique para começar." : "Compartilhe algo sobre carros para começar a conversa."}</p>
    </div>}
    <div className="community-posts">
      {page.items.map(post => <CommunityCard key={post.id} post={post}
        followBusy={followBusy || moreBusy} onFollow={() => changeFollow(post.followId, post)}
        onUpdate={changes => updatePost(post.id, changes)}
        onPartSaved={onPartSaved}
        onRemove={() => setPage(current => ({ ...current, items: current.items.filter(item => item.id !== post.id) }))}/>)}
    </div>
    {page.next && !error && <button type="button" className="ghost-button community-more" disabled={moreBusy || followBusy}
      onClick={showMore}>{moreBusy ? "Carregando…" : "Ver mais publicações"}</button>}
  </section>;
}

function CommunityPageForm({ page, onSaved }: {
  page: CommunityAuthorPage | null; onSaved: (page: CommunityAuthorPage) => void;
}) {
  const [name, setName] = useState(page?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !name.trim()) return;
    setBusy(true);
    setError("");
    try {
      const result = await communityApi<{ page: CommunityAuthorPage }>("/pages", { method: "PUT", body: JSON.stringify({ name }) });
      onSaved(result.page);
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return <form className="panel community-composer community-page-form" onSubmit={save}>
    <h2>{page ? "Editar minha página" : "Criar uma página"}</h2>
    <label>Nome da página<input required maxLength={60} value={name} onChange={event => setName(event.target.value)}/></label>
    {error && <p role="status" className="community-error">{error}</p>}
    <button type="submit" className="primary-button" disabled={busy || !name.trim()}>
      {busy ? "Salvando…" : page ? "Salvar nome" : "Criar página"}
    </button>
  </form>;
}

function CommunityFollowingList({ revision, busy, onUnfollow }: {
  revision: number; busy: boolean; onUnfollow: (id: string) => Promise<void>;
}) {
  const [items, setItems] = useState<CommunityFollow[]>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    communityApi<{ items: CommunityFollow[] }>("/follows", { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setItems(data.items); })
      .catch(error => { if (!controller.signal.aborted) setError(errorText(error)); });
    return () => controller.abort();
  }, [revision, retry]);

  async function unfollow(id: string) {
    setError("");
    try {
      await onUnfollow(id);
      setItems(current => current?.filter(item => item.id !== id));
    } catch (error) {
      setError(errorText(error));
    }
  }

  return <section className="panel community-follow-list" aria-label="Pessoas e páginas seguidas">
    {error && <p className="community-error" role="status">{error}{" "}
      <button type="button" className="ghost-button" onClick={() => { setError(""); setRetry(value => value + 1); }}>Tentar novamente</button>
    </p>}
    {!items && !error && <p role="status">Carregando lista…</p>}
    {items?.length === 0 && <p>Você ainda não segue ninguém.</p>}
    {items && items.length > 0 && <ul>{items.map(item => <li key={item.id}>
      <div><strong>{item.name}</strong><small>{item.kind === "page" ? "Página" : "Pessoa"}</small></div>
      <button type="button" className="ghost-button" aria-label={`Deixar de seguir ${item.name}`}
        disabled={busy} onClick={() => unfollow(item.id)}>Deixar de seguir</button>
    </li>)}</ul>}
  </section>;
}

function CommunityComposer({ vehicle, parts, authorPage, onPublished }: {
  vehicle: string | null; parts: CommunityPartOption[]; authorPage: CommunityAuthorPage | null | undefined; onPublished: () => void;
}) {
  const [body, setBody] = useState("");
  const [topic, setTopic] = useState<CommunityTopic>("geral");
  const [link, setLink] = useState("");
  const [photo, setPhoto] = useState("");
  const [shareVehicle, setShareVehicle] = useState(false);
  const [recommendedPartId, setRecommendedPartId] = useState("");
  const [pageId, setPageId] = useState("");
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const draftId = useRef<string | null>(null);
  const recommendedPart = parts.find(part => part.id === recommendedPartId);

  async function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setLoadingPhoto(true);
    try {
      setPhoto(await preparePhotoAsJpeg(file, maxCommunityPhotoBytes));
    } catch (error) {
      setError(errorText(error));
    } finally {
      setLoadingPhoto(false);
    }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (publishing || loadingPhoto || (!body.trim() && !photo)) return;
    setError("");
    setPublishing(true);
    try {
      draftId.current ??= crypto.randomUUID();
      await communityApi("", {
        method: "POST",
        body: JSON.stringify({ id: draftId.current, body, topic, link: link.trim(), shareVehicle, recommendedPartId,
          pageId: pageId || null, photo: photo.split(",")[1] ?? null }),
      });
      onPublished();
    } catch (error) {
      setError(errorText(error));
    } finally {
      setPublishing(false);
    }
  }

  return <form className="panel community-composer" onSubmit={publish}>
    <h2>Nova publicação</h2>
    {authorPage && <label>Publicar como<select value={pageId} onChange={event => setPageId(event.target.value)}>
      <option value="">Meu perfil pessoal</option>
      <option value={authorPage.id}>{authorPage.name}</option>
    </select></label>}
    <label>O que você quer compartilhar?
      <textarea rows={4} maxLength={1500} placeholder="Escreva sobre qualquer assunto de carros…" value={body}
        onChange={event => setBody(event.target.value)}/>
    </label>
    <div className="form-grid">
      <label>Assunto<select value={topic} onChange={event => setTopic(event.target.value as CommunityTopic)}>
        {communityTopics.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select></label>
      <label>Link opcional<input type="url" maxLength={1000} placeholder="https://" value={link}
        onChange={event => setLink(event.target.value)}/></label>
    </div>
    {parts.length > 0 && <label>
      Recomendar uma peça da minha lista (opcional)
      <select value={recommendedPartId} onChange={event => setRecommendedPartId(event.target.value)}>
        <option value="">Nenhuma peça selecionada</option>
        {parts.map(part => <option key={part.id} value={part.id}>{part.name} · {part.store}</option>)}
      </select>
      {recommendedPart && <small>Quem ler verá {recommendedPart.name}, {recommendedPart.store}, {partCurrency.format(recommendedPart.price)}{recommendedPart.url ? " e o link da peça." : "."}</small>}
    </label>}
    {vehicle && <label className="community-share-vehicle">
      <input type="checkbox" checked={shareVehicle} onChange={event => setShareVehicle(event.target.checked)}/>
      Mostrar veículo nesta publicação <span>{vehicle}</span>
    </label>}
    {photo && <div className="community-photo-preview">
      <img src={photo} alt="Prévia da foto que será publicada"/>
      <button type="button" className="ghost-button" onClick={() => setPhoto("")} disabled={publishing || loadingPhoto}>Remover foto</button>
    </div>}
    {error && <p className="community-error" role="status">{error}</p>}
    <div className="community-composer-actions">
      <label className="ghost-button file-button">
        {loadingPhoto ? "Preparando foto…" : photo ? "Trocar foto" : "Adicionar foto"}
        <input type="file" accept="image/*" className="photo-file-input" onChange={choosePhoto} disabled={loadingPhoto || publishing}/>
      </label>
      <button type="submit" className="primary-button" disabled={publishing || loadingPhoto || (!body.trim() && !photo)}>
        {publishing ? "Publicando…" : "Publicar"}
      </button>
    </div>
  </form>;
}

function CommunityCard({ post, followBusy, onFollow, onUpdate, onPartSaved, onRemove }: {
  post: CommunityPost; followBusy: boolean; onFollow: () => Promise<void>;
  onUpdate: (changes: Partial<CommunityPost>) => void; onPartSaved: () => void; onRemove: () => void;
}) {
  const [showComments, setShowComments] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [count, setCount] = useState(post.comments);

  async function toggleFollow() {
    setError("");
    try {
      await onFollow();
    } catch (error) {
      setError(errorText(error));
    }
  }

  async function saveRecommendedPart() {
    if (busy || post.recommendedPartSaved) return;
    setBusy(true);
    setError("");
    try {
      await communityApi("/save-part", { method: "POST", body: JSON.stringify({ postId: post.id }) });
      onUpdate({ recommendedPartSaved: true });
      onPartSaved();
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function react(kind: ReactionKind) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await communityApi<Pick<CommunityPost, "likes" | "liked" | "saved">>("", {
        method: "PATCH", body: JSON.stringify({ id: post.id, kind, active: kind === "like" ? !post.liked : !post.saved }),
      });
      onUpdate(result);
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy || !window.confirm("Excluir esta publicação e os seus comentários?")) return;
    setBusy(true);
    setError("");
    try {
      await communityApi("?id=" + post.id, { method: "DELETE" });
      onRemove();
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return <article className="panel community-card">
    <header>
      <div className="community-author">
        <span aria-hidden="true">{Array.from(post.author)[0]?.toUpperCase()}</span>
        <div><strong>{post.author}</strong><time dateTime={post.createdAt}>
          {post.authorKind === "page" && "Página · "}{dateText(post.createdAt)}
        </time></div>
      </div>
      <div className="community-card-heading-actions">
        <span className="community-topic">{topicLabel(post.topic)}</span>
        {!post.own && <button type="button" className="ghost-button community-follow-button"
          aria-label={`Seguir ${post.author}`} aria-pressed={Boolean(post.followId)}
          title={post.followId ? "Deixar de seguir" : undefined}
          disabled={followBusy} onClick={toggleFollow}>{post.followId ? "Seguindo" : "Seguir"}</button>}
      </div>
    </header>
    {post.vehicle && <p className="community-car">{post.vehicle}</p>}
    {post.body && <p className="community-body">{post.body}</p>}
    {post.hasPhoto && <img className="community-post-photo" loading="lazy" alt="Foto da publicação"
      src={`/api/community/photo?id=${post.id}`}/>}
    {post.link && <a className="community-link" href={post.link} target="_blank" rel="nofollow ugc noopener noreferrer">{linkName(post.link)} ↗</a>}
    {post.recommendedPart && <div className="community-recommended-part">
      <div>
        <strong>{post.recommendedPart.name}</strong>
        <p>{post.recommendedPart.store} · {partCurrency.format(post.recommendedPart.price)}</p>
        {post.recommendedPart.url && <a className="community-link" href={post.recommendedPart.url}
          target="_blank" rel="nofollow ugc noopener noreferrer">Abrir link da peça ↗</a>}
      </div>
      {!post.own && <button type="button" className="ghost-button" disabled={busy || post.recommendedPartSaved}
        onClick={saveRecommendedPart}>{post.recommendedPartSaved ? "Salva na lista Quero comprar" : "Salvar na minha lista"}</button>}
    </div>}
    <div className="community-card-actions">
      <button type="button" aria-pressed={post.liked} disabled={busy} onClick={() => react("like")}>
        <span aria-hidden="true">{post.liked ? "♥" : "♡"}</span> Curtir{post.likes > 0 && ` (${post.likes})`}
      </button>
      <button type="button" aria-expanded={showComments} onClick={() => setShowComments(value => !value)}>
        Comentários{count > 0 && ` (${count})`}
      </button>
      <button type="button" aria-pressed={post.saved} disabled={busy} onClick={() => react("save")}>{post.saved ? "Salva" : "Salvar"}</button>
      {post.own && <button type="button" className="community-delete" disabled={busy} onClick={remove}>Excluir</button>}
    </div>
    {error && <p className="community-error" role="status">{error}</p>}
    {showComments && <CommunityComments postId={post.id} onCount={change => setCount(value => Math.max(0, value + change))}/>}
  </article>;
}

function CommunityComments({ postId, onCount }: { postId: string; onCount: (change: number) => void }) {
  const [page, setPage] = useState<CommunityPage<CommunityComment>>(initialPage);
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const draftId = useRef<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    communityApi<CommunityPage<CommunityComment>>("/comments?post=" + postId, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setPage(data); })
      .catch(error => { if (!controller.signal.aborted) setError(errorText(error)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [postId, reload]);

  async function more() {
    if (busy || !page.next) return;
    setBusy(true);
    setError("");
    try {
      const query = new URLSearchParams({ post: postId, after: page.next });
      const next = await communityApi<CommunityPage<CommunityComment>>("/comments?" + query);
      setPage(current => ({ items: [...current.items, ...next.items], next: next.next }));
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function comment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || loading || !body.trim()) return;
    setBusy(true);
    setError("");
    try {
      draftId.current ??= crypto.randomUUID();
      const item = await communityApi<CommunityComment>("/comments", {
        method: "POST", body: JSON.stringify({ id: draftId.current, postId, body }),
      });
      draftId.current = null;
      setPage(current => ({ ...current, items: [item, ...current.items.filter(existing => existing.id !== item.id)] }));
      setBody("");
      onCount(1);
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (busy || !window.confirm("Excluir este comentário?")) return;
    setBusy(true);
    setError("");
    try {
      await communityApi("/comments?id=" + id, { method: "DELETE" });
      setPage(current => ({ ...current, items: current.items.filter(item => item.id !== id) }));
      onCount(-1);
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return <section className="community-comments" aria-label="Comentários">
    <form onSubmit={comment}>
      <label>Escreva um comentário<textarea rows={2} maxLength={600} value={body} onChange={event => setBody(event.target.value)}/></label>
      <button className="dark-button" type="submit" disabled={busy || loading || !body.trim()}>Comentar</button>
    </form>
    {loading && <p role="status">Carregando comentários…</p>}
    {error && <p className="community-error" role="status">{error}{" "}
      <button type="button" className="ghost-button" disabled={busy} onClick={() => setReload(value => value + 1)}>Recarregar comentários</button>
    </p>}
    {!loading && !error && page.items.length === 0 && <p>Nenhum comentário ainda.</p>}
    {page.items.map(item => <article key={item.id}>
      <header><strong>{item.author}</strong><time dateTime={item.createdAt}>{dateText(item.createdAt)}</time>
        {item.own && <button type="button" className="community-delete" disabled={busy} onClick={() => remove(item.id)}>Excluir</button>}
      </header>
      <p>{item.body}</p>
    </article>)}
    {page.next && <button type="button" className="ghost-button" onClick={more} disabled={busy}>Ver comentários anteriores</button>}
  </section>;
}
