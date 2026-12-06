"use client";

import { LocalizedError } from "@/app/localized-error";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  initialReportFilters, parseReportFilters, reportCategories, reportContentLabels, reportSortLabels, reportStatusLabels,
  reportTargetLabels, type ModerationReport, type ReportFilters, type ReportPage,
} from "@/lib/moderation-reports";

type ReportAction = "hide" | "restore" | "resolve";

function reportDate(value: string) {
  return new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
}

async function fetchReports(filters: ReportFilters, signal: AbortSignal, after?: string): Promise<ReportPage> {
  const params = new URLSearchParams(filters);
  if (after) params.set("after", after);
  const response = await fetch("/api/gestao/denuncias?" + params, { cache: "no-store", signal });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new Error(result?.error ?? "Não foi possível carregar as denúncias.", { cause: response.status });
  }
  return result;
}

export default function ReportQueue({ active, revision, onLocked, onAccount, onAction }: {
  active: boolean;
  revision: number;
  onLocked: (message: string) => void;
  onAccount: (report: ModerationReport) => void;
  onAction: (action: ReportAction, report: ModerationReport) => void;
}) {
  const [filters, setFilters] = useState<ReportFilters>(initialReportFilters);
  const [page, setPage] = useState<ReportPage | null>(null);
  const [moreLoading, setMoreLoading] = useState(false);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  const advanced = useRef<HTMLFormElement>(null);
  const requestScope = useRef<AbortController>(null);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    requestScope.current = controller;
    setPage(null);
    setMoreLoading(false);
    setError("");
    fetchReports(filters, controller.signal).then(nextPage => {
      if (!controller.signal.aborted) setPage(nextPage);
    }).catch(failure => {
      if (controller.signal.aborted) return;
      const message = failure instanceof Error ? failure.message : "Não foi possível carregar as denúncias.";
      if (failure instanceof Error && failure.cause === 403) onLocked(message);
      else setError(message);
    });
    return () => controller.abort();
  }, [active, filters, onLocked, reload, revision]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new URLSearchParams();
    new FormData(event.currentTarget).forEach((value, key) => fields.set(key, String(value)));
    fields.set("status", filters.status);
    const applied = parseReportFilters(fields);
    if (!applied) {
      setError("Confira as datas. A data final deve ser igual ou posterior à inicial.");
      return;
    }
    setFilters(applied);
  }

  async function loadMore() {
    const signal = requestScope.current?.signal;
    if (!signal || signal.aborted || !page?.next || moreLoading) return;
    setMoreLoading(true);
    setError("");
    try {
      const nextPage = await fetchReports(filters, signal, page.next);
      if (!signal.aborted) {
        const shown = new Set(page.items.map(report => report.id));
        setPage({ items: [...page.items, ...nextPage.items.filter(report => !shown.has(report.id))], next: nextPage.next });
      }
    } catch (failure) {
      if (signal.aborted) return;
      const message = failure instanceof Error ? failure.message : "Não foi possível carregar mais denúncias.";
      if (failure instanceof Error && failure.cause === 403) onLocked(message);
      else setError(message);
    } finally {
      if (!signal.aborted) setMoreLoading(false);
    }
  }

  return <section aria-label="Denúncias" className="management-list">
    <div className="management-actions report-status-filters" role="group" aria-label="Situação da denúncia">
      {Object.entries(reportStatusLabels).map(([value, label]) => <button type="button" key={value}
        className="ghost-button" aria-pressed={filters.status === value}
        onClick={() => {
          const status = value as ReportFilters["status"];
          if (status !== filters.status) setFilters(current => ({ ...current, status }));
        }}>{label}</button>)}
    </div>
    <details className="panel management-item report-filters">
      <summary>Filtros de denúncias</summary>
      <form ref={advanced} onSubmit={applyFilters}>
        <div className="report-filter-grid">
          <label className="report-filter-search">Buscar por autor, motivo ou protocolo
            <input name="search" type="search" maxLength={100} />
          </label>
          <label>Denunciada a partir de<input type="date" name="from" /></label>
          <label>Denunciada até<input type="date" name="to" /></label>
          <label>Tipo de denúncia
            <select name="category">
              <option value="">Todos os tipos</option>
              {Object.entries(reportCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              <option value="uncategorized">Sem categoria</option>
            </select>
          </label>
          <label>Conteúdo denunciado
            <select name="target">
              <option value="">Publicações e comentários</option>
              {Object.entries(reportTargetLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Visibilidade do conteúdo
            <select name="visibility">
              <option value="">Qualquer visibilidade</option>
              {Object.entries(reportContentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Ordenar por
            <select name="sort">
              {Object.entries(reportSortLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        <div className="management-actions">
          <button className="primary-button">Aplicar filtros</button>
          <button type="button" className="ghost-button" onClick={() => {
            advanced.current?.reset();
            setFilters({ ...initialReportFilters });
          }}>Limpar filtros</button>
        </div>
      </form>
    </details>
    {error && <div className="form-error" role="alert"><LocalizedError message={error} />
      {page === null && <button type="button" className="ghost-button" onClick={() => setReload(value => value + 1)}>Tentar novamente</button>}
    </div>}
    {page === null && !error && <p role="status">Carregando denúncias…</p>}
    {page?.items.length === 0 && <p role="status">Nenhuma denúncia para os filtros selecionados.</p>}
    {page?.items.map(report => <article key={report.id} className="panel management-item">
      <h2>{reportTargetLabels[report.targetType]} de {report.author}</h2>
      <p><strong>{report.category ? reportCategories[report.category] : "Sem categoria"}</strong> · {reportContentLabels[report.contentState]}</p>
      <p><strong>Motivo da denúncia</strong> {report.reason}</p>
      {report.body !== null && <p className="legal-request-text">{report.body}</p>}
      <p>Denunciada em <time dateTime={report.createdAt}>{reportDate(report.createdAt)}</time>
        {report.resolvedAt ? <> · Atendida em <time dateTime={report.resolvedAt}>{reportDate(report.resolvedAt)}</time></> : " · Em aberto"}</p>
      <p className="report-protocol">Protocolo {report.id}</p>
      <div className="management-actions">
        {report.body !== null && <button type="button" className="ghost-button" onClick={() => onAction(report.hidden ? "restore" : "hide", report)}>
          {report.hidden ? "Restaurar conteúdo" : "Ocultar conteúdo"}
        </button>}
        {!report.resolvedAt && <button type="button" className="ghost-button" onClick={() => onAction("resolve", report)}>Marcar como atendida</button>}
        <button type="button" className="ghost-button" onClick={() => onAccount(report)}>Ver conta</button>
      </div>
    </article>)}
    {page?.next && <button type="button" className="ghost-button" onClick={loadMore} disabled={moreLoading}>
      {moreLoading ? "Carregando…" : "Carregar mais denúncias"}
    </button>}
  </section>;
}
