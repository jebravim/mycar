"use client";

import { LocalizedError } from "@/app/localized-error";

import { CommunityModerationStatus, ReportContent } from "@/app/community-moderation";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { preparePhotoAsJpeg } from "@/lib/car-photo";
import { communityDiscussionUrl, communityInterests, communityQuestionSearch, communityTopics, maxCommunityPhotoBytes, type CommunityComment, type CommunityFollow, type CommunityPage, type CommunityPreferences,
  type CommunityPost, type CommunityTopic, type CommunityPartOption, type ReactionKind,
  type CommunityDiscussion, type CommunityQuestion, type CommunityReplyNotice } from "@/lib/community";
import { PushControls } from "./push-controls";
import { CommunityAuthorCard, CommunityIdentitySettings, type PublishingIdentity } from "./community-identities";
import { identityCategoryLabel, identityLabels, type CommunityPageIdentity, type CommunityProfile } from "@/lib/community-identities";

const initialPage = { items: [], next: null };
const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "America/Sao_Paulo" });
const partCurrency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const topicLabel = (id: CommunityTopic) => communityTopics.find(topic => topic.id === id)?.label ?? "Geral";
const feedTabs = [
  { id: "recommended", label: "Para você" }, { id: "recent", label: "Recentes" },
  { id: "following", label: "Seguindo" }, { id: "saved", label: "Salvas" }, { id: "solved", label: "Resolvidas" },
] as const;

async function communityApi<T>(path = "", options?: RequestInit): Promise<T> {
  const response = await fetch("/api/community" + path, {
    ...options, headers: { "Content-Type": "application/json" }, cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) window.location.replace("/");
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

export function Community({ active, vehicle, parts, question, initialDiscussion, preferencesKey, identity, createPageRequest, onOpenGarage, onPartSaved }: {
  active: boolean; vehicle: string | null; parts: CommunityPartOption[]; question: CommunityQuestion | null;
  initialDiscussion: CommunityDiscussion | null; preferencesKey?: string; onOpenGarage: () => void; onPartSaved: () => void;
  identity: PublishingIdentity; createPageRequest: number;
}) {
  const interestsStorageKey = preferencesKey ? `mycar-community-interests:${preferencesKey}` : null;
  const [interests, setInterests] = useState(() => {
    if (!interestsStorageKey || typeof window === "undefined") return [];
    try {
      return communityInterests(JSON.parse(localStorage.getItem(interestsStorageKey) ?? "[]"));
    } catch {
      return [];
    }
  });
  const [topic, setTopic] = useState<CommunityTopic | "">("");
  const [feed, setFeed] = useState<(typeof feedTabs)[number]["id"]>("recommended");
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [composer, setComposer] = useState(Boolean(question));
  const [composerQuestion, setComposerQuestion] = useState(question);
  const [discussion, setDiscussion] = useState(initialDiscussion);
  const [discussionPost, setDiscussionPost] = useState<CommunityPost | null>(null);
  const [discussionError, setDiscussionError] = useState("");
  const discussionHeading = useRef<HTMLHeadingElement>(null);
  const discussionTrigger = useRef<HTMLElement | null>(null);
  const discussionScroll = useRef<number | null>(null);
  const exploreDialog = useRef<HTMLDialogElement>(null);
  const exploreButton = useRef<HTMLButtonElement>(null);
  const [pageSettings, setPageSettings] = useState<"profile" | "page" | null>(createPageRequest ? "page" : null);
  const { page: myPage, profile: myProfile, error: pageError, retry: retryIdentity } = identity;
  const [showFollowing, setShowFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [followRevision, setFollowRevision] = useState(0);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<CommunityPage<CommunityPost>>(initialPage);
  const [loading, setLoading] = useState(true);
  const [moreBusy, setMoreBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preferences, setPreferences] = useState<CommunityPreferences>();
  const [preferenceError, setPreferenceError] = useState("");
  const [preferenceBusy, setPreferenceBusy] = useState(false);
  const [modelDraft, setModelDraft] = useState("");
  const [modelFilter, setModelFilter] = useState("");
  const [projectFilter, setProjectFilter] = useState<{ id: string; title: string }>();
  const [dismissedPostId, setDismissedPostId] = useState("");
  const preferenceSequence = useRef(0);
  const requestVersion = useRef(0);
  const moreRequest = useRef<AbortController | null>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const recommendationVehicle = feed === "recommended" ? vehicle : null;
  const params = new URLSearchParams({
    ...(topic ? { topic } : {}), ...(feed === "recent" ? {} : { [feed]: "1" }), ...(search ? { q: search } : {}),
    ...(modelFilter ? { model: modelFilter } : {}), ...(projectFilter ? { project: projectFilter.id } : {}),
  });
  if (feed === "recommended") interests.forEach(interest => params.append("interest", interest));
  const query = params.toString();
  const filtersActive = feed !== "recommended" || Boolean(topic || searchText.trim() || modelFilter || projectFilter);
  const showDiscovery = !filtersActive;
  const highlights = showDiscovery && !loading ? page.items.slice(0, 3) : [];
  const model = vehicle?.split(" · ")[0];
  const hasModelHighlights = highlights.some(post => post.matchesVehicle);

  function toggleInterest(interest: CommunityTopic) {
    const next = communityInterests(interests.includes(interest) ? interests.filter(item => item !== interest) : [...interests, interest]);
    setInterests(next);
    if (interestsStorageKey) {
      try { localStorage.setItem(interestsStorageKey, JSON.stringify(next)); } catch { /* Keep the selection for this visit. */ }
    }
  }

  function openDiscussion(target: CommunityDiscussion, trigger: HTMLElement | null) {
    if (!discussion) {
      discussionScroll.current = window.scrollY;
      discussionTrigger.current = trigger;
    }
    setDiscussionPost(null);
    setDiscussion(target);
  }

  function closeDiscussion(restorePosition = false) {
    setDiscussion(null);
    const trigger = discussionTrigger.current;
    const scroll = discussionScroll.current;
    discussionTrigger.current = null;
    discussionScroll.current = null;
    if (restorePosition) requestAnimationFrame(() => {
      (trigger?.isConnected ? trigger : exploreButton.current)?.focus({ preventScroll: true });
      window.scrollTo({ top: scroll ?? 0, behavior: "instant" });
    });
  }

  function resetFilters() {
    setFeed("recommended");
    setTopic("");
    setSearchText("");
    setSearch("");
    setModelFilter("");
    setProjectFilter(undefined);
  }

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    function refresh() {
      if (document.hidden) return;
      const sequence = preferenceSequence.current;
      communityApi<CommunityPreferences>("/preferences", { signal: controller.signal })
        .then(result => {
          if (!controller.signal.aborted && sequence === preferenceSequence.current) {
            setPreferences(result);
            setPreferenceError("");
          }
        })
        .catch(failure => { if (!controller.signal.aborted && sequence === preferenceSequence.current) setPreferenceError(errorText(failure)); });
    }
    refresh();
    const timer = window.setInterval(refresh, 45_000);
    window.addEventListener("focus", refresh);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [active]);

  async function changePreference(input: object, refreshFeed = true) {
    if (preferenceBusy) return false;
    preferenceSequence.current++;
    setPreferenceBusy(true);
    setPreferenceError("");
    try {
      const result = await communityApi<CommunityPreferences | { ok: boolean }>("/preferences", { method: "POST", body: JSON.stringify(input) });
      if ("models" in result) setPreferences(result);
      if (refreshFeed) setRevision(value => value + 1);
      return true;
    } catch (failure) {
      setPreferenceError(errorText(failure));
      return false;
    } finally {
      preferenceSequence.current++;
      setPreferenceBusy(false);
    }
  }

  function openProject(project: { id: string; title: string }) {
    closeDiscussion();
    setFeed("recent"); setProjectFilter(project); setModelFilter(""); setTopic(""); setSearch(""); setSearchText("");
    if (preferences?.projects.some(item => item.id === project.id && item.unread > 0)) {
      void changePreference({ kind: "project-seen", id: project.id }, false);
    }
    requestAnimationFrame(() => document.getElementById("community-project-feed")?.focus());
  }

  async function dismiss(postId: string, active: boolean) {
    if (!await changePreference({ kind: "dismiss", id: postId, active })) return;
    setDismissedPostId(active ? postId : "");
    if (active && discussion?.postId === postId) closeDiscussion(true);
  }

  function projectActions(post: CommunityPost) {
    const project = post.project;
    const followed = project ? preferences?.projects.some(item => item.id === project.id) ?? project.followed : false;
    return {
      projectFollowed: followed,
      onOpenProject: project ? () => openProject(project) : undefined,
      onFollowProject: project ? () => changePreference({ kind: "project", id: project.id, active: !followed }) : undefined,
      onDismiss: feed === "recommended" && !post.own ? () => dismiss(post.id, true) : undefined,
      commentProfileName: identity.activePage ? identity.profile?.name : undefined,
      preferenceBusy,
    };
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchText.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    discussionScroll.current = null;
    discussionTrigger.current = null;
    setDiscussion(initialDiscussion);
  }, [initialDiscussion]);

  useEffect(() => {
    if (!question) return;
    discussionScroll.current = null;
    discussionTrigger.current = null;
    setDiscussion(null);
    setComposerQuestion(question);
    setComposer(true);
  }, [question]);

  useEffect(() => {
    if (!discussion) return;
    const controller = new AbortController();
    setDiscussionPost(null);
    setDiscussionError("");
    if (discussionHeading.current) {
      discussionHeading.current.focus({ preventScroll: true });
      discussionHeading.current.scrollIntoView({ block: "start" });
    }
    communityApi<CommunityPost>("?post=" + encodeURIComponent(discussion.postId), { signal: controller.signal })
      .then(post => { if (!controller.signal.aborted) setDiscussionPost(post); })
      .catch(error => { if (!controller.signal.aborted) setDiscussionError(errorText(error)); });
    return () => controller.abort();
  }, [discussion]);

  useEffect(() => {
    if (!createPageRequest) return;
    setPageSettings("page");
    setDiscussion(null);
    const frame = requestAnimationFrame(() => document.getElementById("community-identity-settings")?.focus());
    return () => cancelAnimationFrame(frame);
  }, [createPageRequest]);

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
    return () => {
      requestVersion.current++;
      controller.abort();
      moreRequest.current?.abort();
      moreRequest.current = null;
    };
  }, [query, revision, recommendationVehicle]);

  const showMore = useCallback(async () => {
    if (!page.next || moreRequest.current || followBusy) return;
    const controller = new AbortController();
    moreRequest.current = controller;
    const version = requestVersion.current;
    const params = new URLSearchParams(query);
    params.set("after", page.next);
    setMoreBusy(true);
    setError("");
    try {
      const result = await communityApi<CommunityPage<CommunityPost>>("?" + params, { signal: controller.signal });
      if (version !== requestVersion.current) return;
      setPage(current => ({
        items: [...current.items, ...result.items.filter(post => !current.items.some(item => item.id === post.id))],
        next: result.next,
      }));
    } catch (error) {
      if (version === requestVersion.current) setError(errorText(error));
    } finally {
      if (moreRequest.current === controller) moreRequest.current = null;
      if (version === requestVersion.current) setMoreBusy(false);
    }
  }, [page.next, followBusy, query]);

  useEffect(() => {
    if (!active || !page.next || moreBusy || followBusy || error || discussion || !moreButton.current
      || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void showMore();
    }, { rootMargin: "240px 0px" });
    observer.observe(moreButton.current);
    return () => observer.disconnect();
  }, [active, page.next, moreBusy, followBusy, error, discussion, showMore]);

  function updatePost(id: string, changes: Partial<CommunityPost>) {
    setDiscussionPost(current => current?.id === id ? { ...current, ...changes } : current);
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
        setDiscussionPost(current => current
          && (currentId ? current.followId === currentId : current.authorKey === post?.authorKey)
          ? { ...current, followId: nextId } : current);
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
    setComposerQuestion(null);
    setNotice("Publicação compartilhada com a comunidade.");
    setFeed("recent");
    setProjectFilter(undefined);
    setModelFilter("");
    setTopic("");
    setSearchText("");
    setSearch("");
    setRevision(value => value + 1);
  }

  return <section className="community" aria-label="Comunidade">
    <div className="community-toolbar" aria-label="Ações da Comunidade" role="group">
      <button type="button" className={composer ? "ghost-button dialog-close" : "primary-button"} aria-expanded={composer}
        aria-label={composer ? "Fechar publicação" : undefined}
        onClick={() => { setNotice(""); setComposerQuestion(null); if (!composer) closeDiscussion(); setComposer(value => !value); }}>
        {composer ? "×" : "+ Publicar"}
      </button>
      <div className="community-toolbar-actions">
        <button ref={exploreButton} type="button" className="ghost-button" aria-haspopup="dialog" aria-controls="community-explore"
          aria-label={filtersActive ? "Explorar, filtros ativos" : undefined} onClick={() => exploreDialog.current?.showModal()}>
          Explorar{filtersActive && <span aria-hidden="true" className="community-filter-dot"/>}
        </button>
        <CommunityInbox active={active} openedId={discussion?.commentId} projects={preferences?.projects}
          onOpenProject={openProject} onOpen={openDiscussion}/>
      </div>
    </div>
    <div role="status" className="community-status">{notice}</div>
    {identity.activePage && !composer && <p className="community-publishing-as">Novas publicações como <strong>{identity.activePage.name}</strong></p>}
    {preferenceError && <p role="status" className="community-error"><LocalizedError message={preferenceError}/></p>}
    {dismissedPostId && <div className="community-head-actions" role="status">Publicação ocultada do Para você.
      <button type="button" className="ghost-button" disabled={preferenceBusy} onClick={() => dismiss(dismissedPostId, false)}>Desfazer</button>
    </div>}
    <CommunityModerationStatus active={active} />
    {pageSettings && <div className="community-settings-editor">
      <button type="button" className="ghost-button dialog-close" aria-label="Fechar edição de perfil e página" onClick={() => setPageSettings(null)}>×</button>
      {pageError ? <p className="panel community-error" role="status"><LocalizedError message={pageError} />{" "}
      <button type="button" className="ghost-button" onClick={retryIdentity}>Tentar novamente</button>
    </p> : myPage === undefined || !myProfile ? <p role="status">Carregando perfil e página…</p> : (
      <CommunityIdentitySettings key={pageSettings} initialIdentity={pageSettings} profile={myProfile} page={myPage} saveProfile={async draft => {
        const result = await communityApi<{ profile: CommunityProfile }>("/profile", { method: "PUT", body: JSON.stringify(draft) });
        identity.saveProfile(result.profile);
        setNotice("Perfil atualizado.");
        setRevision(value => value + 1);
      }} savePage={async draft => {
        const result = await communityApi<{ page: CommunityPageIdentity }>("/pages", { method: "PUT", body: JSON.stringify(draft) });
        identity.savePage(result.page);
        setNotice(myPage ? "Página atualizada." : "Página criada. Escolha como quer assinar sua próxima publicação.");
        setRevision(value => value + 1);
      }} />
    )}</div>}
    {composer && <div hidden={Boolean(discussion)}><CommunityComposer vehicle={vehicle} parts={parts} identity={identity}
      question={composerQuestion} onPublished={published} onOpenAnswer={(postId, trigger) => openDiscussion({ postId }, trigger)}/></div>}
    {discussion && <section className="community-discussion" aria-labelledby="community-discussion">
      <div className="community-discussion-heading">
        <h2 id="community-discussion" ref={discussionHeading} tabIndex={-1}>Conversa</h2>
        <button type="button" className="ghost-button" onClick={() => closeDiscussion(true)}>Voltar ao feed</button>
      </div>
      {discussionError ? <p className="panel community-error" role="status"><LocalizedError message={discussionError} /></p>
        : !discussionPost ? <p role="status">Carregando conversa…</p>
        : <CommunityCard key={discussionPost.id + (discussion.commentId ?? "")} post={discussionPost} openComments
            {...projectActions(discussionPost)}
            focusedComment={discussion.commentId} followBusy={followBusy || moreBusy}
            onFollow={() => changeFollow(discussionPost.followId, discussionPost)}
            onUpdate={changes => updatePost(discussionPost.id, changes)} onPartSaved={onPartSaved}
            onRemove={() => {
              setPage(current => ({ ...current, items: current.items.filter(item => item.id !== discussionPost.id) }));
              closeDiscussion(true);
            }}/>}
    </section>}
    <dialog ref={exploreDialog} id="community-explore" className="community-sheet" aria-labelledby="community-explore-title">
      <div className="community-sheet-content">
        <header className="community-sheet-header">
          <h2 id="community-explore-title">Explorar a Comunidade</h2>
          <button type="button" className="ghost-button dialog-close" aria-label="Fechar Explorar" onClick={() => exploreDialog.current?.close()}>×</button>
        </header>
        <form onSubmit={event => { event.preventDefault(); setSearch(searchText.trim()); closeDiscussion(); exploreDialog.current?.close(); }}>
          <label className="community-search">Buscar na comunidade
            <input type="search" maxLength={100} placeholder="Modelo, peça ou assunto" value={searchText}
              onChange={event => setSearchText(event.target.value)}/>
          </label>
        </form>
        <div className="community-filters">
          <div className="community-switch" role="group" aria-label="Publicações">
            {feedTabs.map(tab => <button key={tab.id} type="button" aria-pressed={feed === tab.id}
              onClick={() => { setFeed(tab.id); setProjectFilter(undefined); }}>{tab.label}</button>)}
          </div>
          <label>Assunto<select value={topic} onChange={event => setTopic(event.target.value as CommunityTopic | "")}>
            <option value="">Todos os assuntos</option>
            {communityTopics.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select></label>
        </div>
        {modelFilter && feed !== "solved" && <div className="community-head-actions"><strong>Modelo · {modelFilter}</strong>
          <button type="button" className="ghost-button" onClick={() => setModelFilter("")}>Limpar modelo</button>
        </div>}
        {feed === "solved" && <form key={modelFilter} className="community-model-form" onSubmit={event => {
          event.preventDefault();
          setModelFilter(String(new FormData(event.currentTarget).get("model") ?? "").trim());
        }}>
          <label>Filtrar dúvidas por modelo<input name="model" defaultValue={modelFilter} maxLength={110} placeholder="Ex.: Audi A3"/></label>
          <button className="ghost-button">Aplicar filtro</button>
        </form>}
        <details className="community-explore-section">
          <summary>{model ? `Para o seu ${model}` : "Encontre conversas sobre seu carro"}</summary>
          <section className="community-discovery" aria-label="Recomendações para seu carro">
            <div className="community-discovery-heading">
              {!model ? <><p>Cadastre seu modelo para encontrar dúvidas, relatos e projetos de outros donos.</p>
                <button type="button" className="ghost-button" onClick={() => { exploreDialog.current?.close(); onOpenGarage(); }}>Cadastrar meu carro</button></>
                : <p>{hasModelHighlights ? "As conversas sobre seu modelo aparecem primeiro no Para você."
                  : "Escolha assuntos de que gosta para personalizar o Para você."}</p>}
            </div>
            {highlights.length > 0 && <ul className="community-discovery-posts" aria-label="Publicações em destaque">
              {highlights.map(post => <li key={post.id}>
                <button type="button" onClick={() => {
                  exploreDialog.current?.close();
                openDiscussion({ postId: post.id }, exploreButton.current);
                }}>
                  <small>{topicLabel(post.topic)}{post.matchesVehicle && " · Seu modelo"}</small>
                  <strong>{post.body.trim() || `Foto de ${post.author}`}</strong>
                </button>
              </li>)}
            </ul>}
          </section>
        </details>
        <details className="community-interests community-explore-section">
          <summary>Escolher assuntos{interests.length > 0 && ` (${interests.length})`}</summary>
          <div role="group" aria-label="Assuntos que quero ver">
            {communityTopics.map(item => <button key={item.id} type="button" className="ghost-button"
              aria-pressed={interests.includes(item.id)} onClick={() => toggleInterest(item.id)}>{item.label}</button>)}
          </div>
        </details>
        <details className="community-models community-explore-section">
          <summary>Modelos que acompanho{Boolean(preferences?.models.length) && ` (${preferences?.models.length})`}</summary>
          <p className="community-recommendation-note">O Para você usa os modelos e projetos que você acompanha, curtidas, itens salvos e o que você marca como sem interesse.</p>
          <form className="community-model-form" onSubmit={async event => {
            event.preventDefault();
            if (await changePreference({ kind: "model", label: modelDraft, active: true })) setModelDraft("");
          }}>
            <label>Marca e modelo<input value={modelDraft} onChange={event => setModelDraft(event.target.value)} maxLength={110} placeholder="Ex.: Honda Civic" required/></label>
            <button className="primary-button" disabled={preferenceBusy || modelDraft.trim().length < 2}>Acompanhar modelo</button>
          </form>
          {preferences?.models.map(item => <div className="community-head-actions" key={item.key}>
            <button type="button" className="ghost-button" onClick={() => {
              setProjectFilter(undefined); setModelFilter(item.label); setSearchText(""); setSearch(""); setTopic("");
              closeDiscussion(); exploreDialog.current?.close();
            }}>
              Ver publicações de {item.label}
            </button>
            <button type="button" className="ghost-button" aria-label={`Deixar de acompanhar ${item.label}`} disabled={preferenceBusy}
              onClick={() => changePreference({ kind: "model", label: item.label, active: false })}>Remover</button>
          </div>)}
        </details>
        {feed === "following" && preferences?.projects.length ? <div className="community-head-actions" aria-label="Projetos acompanhados">
          {preferences.projects.map(project => <button key={project.id} type="button" className="ghost-button"
            onClick={() => { exploreDialog.current?.close(); openProject(project); }}>{project.title}</button>)}
        </div> : null}
        {feed === "following" && <div className="community-follow-settings">
          <button type="button" className="ghost-button" aria-expanded={showFollowing}
            onClick={() => setShowFollowing(value => !value)}>{showFollowing ? "Fechar lista" : "Gerenciar quem sigo"}</button>
          {showFollowing && <CommunityFollowingList revision={followRevision} busy={followBusy || moreBusy}
            onUnfollow={id => changeFollow(id)}/>}
        </div>}
        <button type="button" className="ghost-button community-explore-profile" onClick={() => {
          exploreDialog.current?.close(); closeDiscussion(); setNotice(""); setPageSettings("profile");
          requestAnimationFrame(() => document.getElementById("community-identity-settings")?.focus());
        }}>Perfil e página</button>
        <footer className="community-sheet-footer">
          {filtersActive && <button type="button" className="ghost-button" onClick={resetFilters}>Limpar filtros</button>}
          <button type="button" className="primary-button" onClick={() => {
            setSearch(searchText.trim()); exploreDialog.current?.close(); closeDiscussion();
          }}>Ver publicações</button>
        </footer>
      </div>
    </dialog>
    <div className="community-feed-content" hidden={Boolean(discussion)}>
    {projectFilter && <div className="community-head-actions">
      <h2 id="community-project-feed" tabIndex={-1}>{projectFilter.title}</h2>
      <button type="button" className="ghost-button" onClick={resetFilters}>Voltar ao Para você</button>
    </div>}
    {loading && <p className="panel community-empty" role="status">Carregando a comunidade…</p>}
    {error && <p className="panel community-error" role="status"><LocalizedError message={error} />{" "}
      <button type="button" className="ghost-button" onClick={() => page.next ? showMore() : setRevision(value => value + 1)}>Tentar novamente</button>
    </p>}
    {!loading && !error && page.items.length === 0 && <div className="panel community-empty">
      <strong>{feed === "solved" ? "Nenhuma dúvida resolvida encontrada" : search || modelFilter ? "Nenhuma publicação encontrada" : feed === "saved" ? "Nenhuma publicação salva"
        : feed === "following" ? "Nenhuma publicação de quem você segue"
        : topic ? "Nenhuma publicação neste assunto" : "Ainda não há publicações"}</strong>
      <p>{feed === "solved" ? "Tente outro termo ou modelo. As dúvidas aparecem aqui quando o autor destaca uma resposta útil."
        : search || modelFilter ? "Tente outro termo ou altere os filtros." : feed === "saved" ? "As publicações que você salvar aparecem aqui."
        : feed === "following" ? (topic ? "Escolha outro assunto para ver mais publicações." : "Encontre pessoas e páginas em Para você e toque em Seguir.")
        : topic ? "Escolha outro assunto ou publique para começar." : "Compartilhe algo sobre carros para começar a conversa."}</p>
      {showDiscovery ? (!model && <button className="ghost-button" type="button" onClick={onOpenGarage}>Cadastrar meu carro</button>)
        : <button type="button" className="ghost-button" onClick={resetFilters}>Voltar ao Para você</button>}
    </div>}
    <div className="community-posts">
      {page.items.map(post => <CommunityCard key={post.id} post={post}
        {...projectActions(post)}
        followBusy={followBusy || moreBusy} onFollow={() => changeFollow(post.followId, post)}
        onUpdate={changes => updatePost(post.id, changes)}
        onPartSaved={onPartSaved}
        onRemove={() => setPage(current => ({ ...current, items: current.items.filter(item => item.id !== post.id) }))}/>)}
    </div>
    {page.next && !error && <button type="button" ref={moreButton} className="ghost-button community-more" disabled={moreBusy || followBusy}
      onClick={showMore}>{moreBusy ? "Carregando…" : "Ver mais publicações"}</button>}
    </div>
  </section>;
}

function CommunityInbox({ active, openedId, projects, onOpenProject, onOpen }: {
  active: boolean; openedId?: string; projects?: CommunityPreferences["projects"];
  onOpenProject: (project: { id: string; title: string }) => void;
  onOpen: (discussion: CommunityDiscussion, trigger: HTMLButtonElement | null) => void;
}) {
  const [inbox, setInbox] = useState<{ items: CommunityReplyNotice[]; unread: number }>();
  const dialog = useRef<HTMLDialogElement>(null);
  const activityButton = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    async function refresh() {
      if (document.hidden) return;
      try {
        const data = await communityApi<{ items: CommunityReplyNotice[]; unread: number }>("/notifications", { signal: controller.signal });
        if (!controller.signal.aborted) { setInbox(data); setError(""); }
      } catch (error) {
        if (!controller.signal.aborted) setError(errorText(error));
      }
    }
    void refresh();
    const interval = window.setInterval(refresh, 45_000);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [active, revision]);

  useEffect(() => {
    if (!openedId) return;
    communityApi("/notifications", { method: "PATCH", body: JSON.stringify({ commentId: openedId }) })
      .then(() => setRevision(value => value + 1))
      .catch(error => setError(errorText(error)));
  }, [openedId]);

  async function markAll() {
    setBusy(true);
    try {
      await communityApi("/notifications", { method: "PATCH", body: JSON.stringify({ all: true }) });
      setRevision(value => value + 1);
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  const newProjects = projects?.filter(project => project.unread > 0) ?? [];
  const unread = (inbox?.unread ?? 0) + newProjects.reduce((total, project) => total + project.unread, 0);

  return <>
    <button ref={activityButton} type="button" className="ghost-button" aria-haspopup="dialog" aria-controls="community-activity"
      aria-label={unread ? `Atividade, ${unread} ${unread === 1 ? "novo aviso" : "novos avisos"}` : undefined}
      onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
      Atividade{unread > 0 && <span className="community-activity-count" aria-hidden="true">{unread > 99 ? "99+" : unread}</span>}
    </button>
    <dialog id="community-activity" className="community-sheet" ref={dialog} onClose={() => setOpen(false)} aria-labelledby="community-activity-title">
      <div className="community-sheet-content community-inbox">
        <header className="community-sheet-header">
          <h2 id="community-activity-title">Atividade</h2>
          <button type="button" className="ghost-button dialog-close" aria-label="Fechar Atividade" onClick={() => dialog.current?.close()}>×</button>
        </header>
        {newProjects.length > 0 && <section className="community-project-notices" aria-label="Novidades dos projetos">
          <strong>Novidades dos projetos</strong>
          {newProjects.map(project => <button key={project.id} type="button" className="ghost-button" onClick={() => {
            dialog.current?.close(); onOpenProject(project);
          }}>{project.title} · {project.unread} {project.unread === 1 ? "atualização" : "atualizações"}</button>)}
        </section>}
        <strong>Respostas às suas publicações</strong>
        {error && <p className="community-error" role="status"><LocalizedError message={error} />{" "}
          <button type="button" className="ghost-button" onClick={() => setRevision(value => value + 1)}>Tentar novamente</button>
        </p>}
        {!inbox && !error && <p role="status">Carregando avisos…</p>}
        {inbox?.items.length === 0 && <p>Nenhuma resposta por enquanto.</p>}
        {Boolean(inbox?.unread) && <button type="button" className="ghost-button" disabled={busy}
          onClick={markAll}>Marcar todos como lidos</button>}
        {inbox && inbox.items.length > 0 && <ul>
          {inbox.items.map(item => <li key={item.commentId}>
            <button type="button" className="community-notice" onClick={() => {
              dialog.current?.close();
              onOpen({ postId: item.postId, commentId: item.commentId }, activityButton.current);
            }}>
              <strong>{item.author} respondeu{item.read ? "" : " · Novo"}</strong>
              <span>{item.body}</span>
              <small>{dateText(item.createdAt)}</small>
            </button>
          </li>)}
        </ul>}
        {open && <PushControls kind="community"/>}
      </div>
    </dialog>
  </>;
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
    {error && <p className="community-error" role="status"><LocalizedError message={error} />{" "}
      <button type="button" className="ghost-button" onClick={() => { setError(""); setRetry(value => value + 1); }}>Tentar novamente</button>
    </p>}
    {!items && !error && <p role="status">Carregando lista…</p>}
    {items?.length === 0 && <p>Você ainda não segue ninguém.</p>}
    {items && items.length > 0 && <ul>{items.map(item => <li key={item.id}>
      <div><strong>{item.name}</strong><small>{item.identityMode ? identityLabels[item.identityMode] : item.kind === "page" ? "Página" : "Perfil pessoal"}</small></div>
      <button type="button" className="ghost-button" aria-label={`Deixar de seguir ${item.name}`}
        disabled={busy} onClick={() => unfollow(item.id)}>Deixar de seguir</button>
    </li>)}</ul>}
  </section>;
}

function CommunityComposer({ vehicle, parts, identity, question, onPublished, onOpenAnswer }: {
  vehicle: string | null; parts: CommunityPartOption[]; identity: PublishingIdentity; onOpenAnswer: (id: string, trigger: HTMLButtonElement) => void;
  question: CommunityQuestion | null; onPublished: () => void;
}) {
  const [body, setBody] = useState("");
  const [topic, setTopic] = useState<CommunityTopic>("geral");
  const [link, setLink] = useState("");
  const [photo, setPhoto] = useState("");
  const [shareVehicle, setShareVehicle] = useState(false);
  const [recommendedPartId, setRecommendedPartId] = useState("");
  const [draftPage, setDraftPage] = useState<string>();
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState<CommunityPost[]>([]);
  const draftId = useRef<string | null>(null);
  const bodyField = useRef<HTMLTextAreaElement>(null);
  const recommendedPart = parts.find(part => part.id === recommendedPartId);
  const canPublish = Boolean(photo || body.trim());
  const bodyPlaceholder = question?.source === "pecas" ? "Ex.: Qual pastilha de freio serve no meu carro?"
    : question ? "Ex.: O que pode causar barulho ao frear?" : "Escreva sobre qualquer assunto de carros…";
  const questionSearch = question || topic === "duvidas" ? communityQuestionSearch(body).join(" ") : "";
  const defaultPageId = identity.activePage?.id ?? "";
  const selectedPageId = draftPage !== undefined && (draftPage === "" || draftPage === identity.page?.id) ? draftPage : defaultPageId;

  useEffect(() => { setDraftPage(undefined); }, [defaultPageId]);

  useEffect(() => {
    setSuggestions([]);
    if (!questionSearch || questionSearch.length < 8) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ related: "1", q: questionSearch.slice(0, 100) });
      communityApi<CommunityPage<CommunityPost>>("?" + params, { signal: controller.signal })
        .then(result => { if (!controller.signal.aborted) setSuggestions(result.items); }).catch(() => {});
    }, 500);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [questionSearch]);

  useEffect(() => {
    if (!question) return;
    bodyField.current?.focus({ preventScroll: true });
    bodyField.current?.scrollIntoView({ block: "center" });
  }, [question]);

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
    if (publishing || loadingPhoto || !canPublish || !identity.profile) return;
    setError("");
    setPublishing(true);
    try {
      draftId.current ??= crypto.randomUUID();
      await communityApi("", {
        method: "POST",
        body: JSON.stringify({ id: draftId.current, body, ...(question ? { question: true } : { topic }), link: link.trim(), shareVehicle, recommendedPartId,
          pageId: selectedPageId || null, photo: photo.split(",")[1] ?? null }),
      });
      onPublished();
    } catch (error) {
      setError(errorText(error));
    } finally {
      setPublishing(false);
    }
  }

  return <form className="panel community-composer" onSubmit={publish}>
    <h2>{question ? "Perguntar à comunidade" : "Nova publicação"}</h2>
    {identity.page && identity.profile && <label>Publicar como
      <select value={selectedPageId} disabled={publishing} onChange={event => setDraftPage(event.target.value)}>
        <option value="">{identity.profile.name} · {identityLabels[identity.profile.mode]}</option>
        <option value={identity.page.id}>{identity.page.name} · Página</option>
      </select>
    </label>}
    <label>{question ? "Qual é sua dúvida?" : "O que você quer compartilhar?"}
      <textarea id={question ? "comunidade-pergunta" : undefined} ref={bodyField} rows={4} maxLength={1500} placeholder={bodyPlaceholder} value={body}
        onChange={event => setBody(event.target.value)}/>
    </label>
    {suggestions.length > 0 && <aside className="community-related">
      <strong>Dúvidas parecidas já respondidas</strong>
      {suggestions.map(post => <button type="button" className="ghost-button" key={post.id} onClick={event => onOpenAnswer(post.id, event.currentTarget)}>
        {post.body.trim().slice(0, 150) || "Ver resposta da comunidade"}
      </button>)}
    </aside>}
    <div className={question ? undefined : "form-grid"}>
      {!question && <label>Assunto<select value={topic} onChange={event => setTopic(event.target.value as CommunityTopic)}>
        {communityTopics.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select></label>}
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
    {identity.error ? <div className="community-head-actions" role="status">
      <LocalizedError message={identity.error}/>
      <button type="button" className="ghost-button" onClick={identity.retry}>Tentar novamente</button>
    </div> : !identity.profile && <p role="status">Carregando perfil e página…</p>}
    {error && <p className="community-error" role="status"><LocalizedError message={error} /></p>}
    <div className="community-composer-actions">
      <label className="ghost-button file-button">
        {loadingPhoto ? "Preparando foto…" : photo ? "Trocar foto" : "Adicionar foto"}
        <input type="file" accept="image/*" className="photo-file-input" onChange={choosePhoto} disabled={loadingPhoto || publishing}/>
      </label>
      <button type="submit" className="primary-button" disabled={publishing || loadingPhoto || !canPublish || !identity.profile}>
        {publishing ? "Publicando…" : "Publicar"}
      </button>
    </div>
  </form>;
}

function CommunityCard({ post, openComments, focusedComment, followBusy, onFollow, onUpdate, onPartSaved, onRemove,
  projectFollowed, onOpenProject, onFollowProject, onDismiss, commentProfileName, preferenceBusy }: {
  post: CommunityPost; followBusy: boolean; onFollow: () => Promise<void>;
  openComments?: boolean; focusedComment?: string;
  onUpdate: (changes: Partial<CommunityPost>) => void; onPartSaved: () => void; onRemove: () => void;
  projectFollowed: boolean; onOpenProject?: () => void; onFollowProject?: () => Promise<boolean>;
  onDismiss?: () => void; commentProfileName?: string; preferenceBusy: boolean;
}) {
  const [showComments, setShowComments] = useState(Boolean(openComments));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [count, setCount] = useState(post.comments);
  const [shareUrl, setShareUrl] = useState("");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "manual">("idle");
  const postMenu = useRef<HTMLDetailsElement>(null);
  const shareOptionsId = `share-options-${post.id}`;

  function toggleShare() {
    setCopyState("idle");
    setShareUrl(shareUrl ? "" : new URL(communityDiscussionUrl({ postId: post.id }, "login"), location.origin).href);
  }

  async function copyShareUrl() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyState("copied");
    } catch {
      setCopyState("manual");
    }
  }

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
        <div>
          {post.authorInfo ? <CommunityAuthorCard name={post.author} info={post.authorInfo}
            garagePostId={post.authorKind === "person" ? post.id : undefined}/> : <strong>{post.author}</strong>}
          <time dateTime={post.createdAt}>
            {post.authorInfo && post.authorInfo.mode !== "personal"
              ? [identityLabels[post.authorInfo.mode], identityCategoryLabel(post.authorInfo.mode, post.authorInfo.category)].filter(Boolean).join(" · ") + " · "
              : post.authorKind === "page" ? "Página · " : ""}
            {dateText(post.createdAt)}
          </time>
        </div>
      </div>
      <div className="community-card-heading-actions">
        <span className="community-topic">{post.acceptedCommentId ? "Dúvida resolvida"
          : post.questionTopic ? `Dúvida · ${topicLabel(post.questionTopic)}` : topicLabel(post.topic)}</span>
        {!post.own && <button type="button" className="ghost-button community-follow-button"
          aria-label={`Seguir ${post.author}`} aria-pressed={Boolean(post.followId)}
          title={post.followId ? "Deixar de seguir" : undefined}
          disabled={followBusy} onClick={toggleFollow}>{post.followId ? "Seguindo" : "Seguir"}</button>}
        <details ref={postMenu} className="community-post-menu" onBlur={event => {
          const menu = event.currentTarget;
          if (!menu.contains(event.relatedTarget) && !menu.querySelector("dialog[open]")) menu.open = false;
        }}>
          <summary aria-label="Mais opções da publicação" title="Mais opções"><span aria-hidden="true">⋯</span></summary>
          <div className="community-post-options">
            {post.own ? <button type="button" className="ghost-button community-delete" disabled={busy} onClick={remove}>Excluir publicação</button>
              : <ReportContent type="post" id={post.id} />}
            {onDismiss && <button type="button" className="ghost-button" disabled={preferenceBusy} onClick={() => {
              if (postMenu.current) postMenu.current.open = false;
              onDismiss();
            }}>Não tenho interesse</button>}
          </div>
        </details>
      </div>
    </header>
    {post.project && <div className="community-head-actions community-project-link">
      <button type="button" className="ghost-button" onClick={onOpenProject}>{post.project.title} · Ver atualizações</button>
      {!post.own && <button type="button" className="ghost-button" aria-pressed={projectFollowed} disabled={preferenceBusy}
        onClick={onFollowProject}>{projectFollowed ? "Acompanhando projeto" : "Acompanhar projeto"}</button>}
    </div>}
    {post.vehicle && <p className="community-car">{post.vehicle}</p>}
    {post.body && <p className="community-body">{post.body}</p>}
    {post.acceptedAnswer && <blockquote className="community-accepted-preview">
      <strong>Resposta destacada · {post.acceptedAnswer.author}</strong>
      <p>{post.acceptedAnswer.body}</p>
    </blockquote>}
    {post.hasPhoto && <img className="community-post-photo" loading="lazy" decoding="async" alt="Foto da publicação"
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
        {post.topic === "duvidas" ? "Respostas" : "Comentários"}{count > 0 && ` (${count})`}
      </button>
      <button type="button" aria-pressed={post.saved} disabled={busy} onClick={() => react("save")}>{post.saved ? "Salva" : "Salvar"}</button>
      <button type="button" aria-expanded={Boolean(shareUrl)} aria-controls={shareOptionsId} onClick={toggleShare}>Compartilhar</button>
    </div>
    <div id={shareOptionsId} className="community-share-options" hidden={!shareUrl}>
      {shareUrl && <>
        <a className="ghost-button" target="_blank" rel="noopener noreferrer"
          href={`https://wa.me/?text=${encodeURIComponent(`Veja esta publicação no MyCar: ${shareUrl}`)}`}>WhatsApp</a>
        <button type="button" className="ghost-button" onClick={copyShareUrl}>Copiar link</button>
        {copyState === "copied" && <span role="status">Link copiado.</span>}
        {copyState === "manual" && <label>Selecione e copie o link
          <input type="url" value={shareUrl} readOnly onFocus={event => event.currentTarget.select()}/>
        </label>}
      </>}
    </div>
    {error && <p className="community-error" role="status"><LocalizedError message={error} /></p>}
    {showComments && <CommunityComments postId={post.id} focusedComment={focusedComment} mayHighlight={post.own && post.topic === "duvidas"}
      profileName={commentProfileName}
      onHighlight={acceptedCommentId => onUpdate({ acceptedCommentId })}
      onCount={change => setCount(value => Math.max(0, value + change))}/>}
  </article>;
}

function CommunityComments({ postId, focusedComment, mayHighlight, profileName, onCount, onHighlight }: {
  postId: string; focusedComment?: string; mayHighlight: boolean; profileName?: string;
  onCount: (change: number) => void; onHighlight: (id: string | null) => void;
}) {
  const [page, setPage] = useState<CommunityPage<CommunityComment>>(initialPage);
  const [acceptedId, setAcceptedId] = useState<string | null>(null);
  const [pinned, setPinned] = useState<CommunityComment[]>([]);
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const draftId = useRef<string | null>(null);
  const focusedReply = useRef<HTMLElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ post: postId, ...(focusedComment ? { focus: focusedComment } : {}) });
    communityApi<CommunityPage<CommunityComment> & { pinned?: CommunityComment[]; acceptedId?: string | null }>(
      "/comments?" + params, { signal: controller.signal },
    ).then(data => {
      if (controller.signal.aborted) return;
      setPage(data);
      setPinned(data.pinned ?? []);
      setAcceptedId(data.acceptedId ?? null);
    })
      .catch(error => { if (!controller.signal.aborted) setError(errorText(error)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [postId, focusedComment, reload]);

  useEffect(() => {
    if (loading || !focusedReply.current) return;
    focusedReply.current.focus({ preventScroll: true });
    focusedReply.current.scrollIntoView({ block: "center" });
  }, [focusedComment, loading]);

  async function highlight(item: CommunityComment) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await communityApi<{ acceptedId: string | null }>("/comments", {
        method: "PATCH", body: JSON.stringify({ postId, commentId: acceptedId === item.id ? null : item.id }),
      });
      setAcceptedId(result.acceptedId);
      setPinned(current => [
        ...current.filter(comment => comment.id === focusedComment && comment.id !== result.acceptedId),
        ...(result.acceptedId ? [item] : []),
      ]);
      onHighlight(result.acceptedId);
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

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
      setPinned(current => current.filter(item => item.id !== id));
      if (id === acceptedId) {
        setAcceptedId(null);
        onHighlight(null);
      }
      onCount(-1);
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return <section className="community-comments" aria-label="Comentários">
    <form onSubmit={comment}>
      {profileName && <p className="community-publishing-as">Comentando com seu perfil de {profileName}.</p>}
      <label>Escreva um comentário<textarea rows={2} maxLength={600} value={body} onChange={event => setBody(event.target.value)}/></label>
      <button className="dark-button" type="submit" disabled={busy || loading || !body.trim()}>Comentar</button>
    </form>
    {loading && <p role="status">Carregando comentários…</p>}
    {error && <p className="community-error" role="status"><LocalizedError message={error} />{" "}
      <button type="button" className="ghost-button" disabled={busy} onClick={() => setReload(value => value + 1)}>Recarregar comentários</button>
    </p>}
    {!loading && !error && page.items.length === 0 && <p>Nenhum comentário ainda.</p>}
    {[...pinned].sort((a, b) => Number(b.id === focusedComment) - Number(a.id === focusedComment))
      .concat(page.items.filter(item => !pinned.some(comment => comment.id === item.id))).map(item =>
      <article key={item.id} ref={item.id === focusedComment ? focusedReply : undefined}
        tabIndex={item.id === focusedComment ? -1 : undefined}
        className={item.id === acceptedId || item.id === focusedComment ? "community-featured-comment" : undefined}>
      <header><strong>{item.author}</strong>{item.professional && <small>Profissional</small>}
        <time dateTime={item.createdAt}>{dateText(item.createdAt)}</time>
        {item.own && <button type="button" className="community-delete" disabled={busy} onClick={() => remove(item.id)}>Excluir</button>}
      </header>
      {item.id === acceptedId && <strong className="community-accepted-label">Resposta destacada</strong>}
      <p>{item.body}</p>
      {!item.own && <ReportContent type="comment" id={item.id} />}
      {mayHighlight && <button type="button" className="ghost-button community-highlight" disabled={busy}
        onClick={() => highlight(item)}>{item.id === acceptedId ? "Remover destaque" : "Marcar como resposta útil"}</button>}
    </article>)}
    {page.next && <button type="button" className="ghost-button" onClick={more} disabled={busy}>Ver comentários anteriores</button>}
  </section>;
}
