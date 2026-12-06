"use client";

import { LocalizedError } from "@/app/localized-error";

import { useEffect, useState } from "react";
import { MOTUL_GUIDE_URL, type MotulBrand, type MotulCatalogOption } from "@/lib/oil-lookup";

export type MotulVehicleSelection = { brand: string; model: string; year: number; engine: string; motulGuideId: string };

function useCatalog<T extends MotulCatalogOption>(query: string | null, attempt: number) {
  const [result, setResult] = useState<{ query: string; attempt: number; options: T[]; error: string } | null>(null);
  useEffect(() => {
    if (query === null) return;
    const controller = new AbortController();
    fetch("/api/motul-catalog?" + query, { signal: controller.signal })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "O catálogo da Motul está indisponível.");
        if (!controller.signal.aborted) setResult({ query, attempt, options: data.options, error: "" });
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setResult({ query, attempt, options: [], error: error instanceof Error ? error.message : "Falha na consulta." });
        }
      });
    return () => controller.abort();
  }, [attempt, query]);
  const current = result?.query === query && result.attempt === attempt ? result : null;
  return { options: current?.options ?? [], error: current?.error ?? "", loading: query !== null && !current };
}

function MotulOptions({ onSelect }: { onSelect: (vehicle: MotulVehicleSelection) => void }) {
  const [brandId, setBrandId] = useState("");
  const [year, setYear] = useState("");
  const [modelId, setModelId] = useState("");
  const [engineId, setEngineId] = useState("");
  const [attempt, setAttempt] = useState(0);
  const brands = useCatalog<MotulBrand>("", attempt);
  const models = useCatalog(brandId && year ? new URLSearchParams({ brand: brandId, year }).toString() : null, attempt);
  const engines = useCatalog(modelId ? new URLSearchParams({ model: modelId }).toString() : null, attempt);
  const brand = brands.options.find(item => item.id === brandId);
  const model = models.options.find(item => item.id === modelId);
  const engine = engines.options.find(item => item.id === engineId);
  const error = brands.error || models.error || engines.error;
  const loading = brands.loading || models.loading || engines.loading;
  const noOptions = !loading && !error && (brands.options.length === 0
    || (Boolean(year) && models.options.length === 0) || (Boolean(modelId) && engines.options.length === 0));

  return <div className="motul-picker-controls">
    <div className="form-grid">
      <label>Marca na Motul<select value={brandId} disabled={brands.loading} onChange={event => {
        setBrandId(event.target.value); setYear(""); setModelId(""); setEngineId("");
      }}><option value="">Selecione</option>
        {brands.options.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <label>Ano na Motul<select value={year} disabled={!brand} onChange={event => {
        setYear(event.target.value); setModelId(""); setEngineId("");
      }}><option value="">Selecione</option>
        {brand?.years.map(item => <option key={item} value={item}>{item}</option>)}
      </select></label>
      <label>Modelo na Motul<select value={modelId} disabled={!year || models.loading} onChange={event => {
        setModelId(event.target.value); setEngineId("");
      }}><option value="">Selecione</option>
        {models.options.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <label>Motor na Motul<select value={engineId} disabled={!model || engines.loading}
        onChange={event => setEngineId(event.target.value)}><option value="">Selecione</option>
        {engines.options.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
    </div>
    {loading && <p role="status">Carregando opções da Motul…</p>}
    {error && <div role="status"><p><LocalizedError message={error} /></p>
      <button type="button" className="ghost-button" onClick={() => setAttempt(value => value + 1)}>Tentar novamente</button>
    </div>}
    {noOptions && <p role="status">Nenhuma opção encontrada. <a href={MOTUL_GUIDE_URL} target="_blank" rel="noreferrer">Abrir o Guia Motul</a></p>}
    <button type="button" className="dark-button" disabled={!brand || !model || !engine}
      onClick={() => {
        if (brand && model && engine) onSelect({ brand: brand.name, model: model.name,
          year: Number(year), engine: engine.name, motulGuideId: engine.id });
      }}>Usar este veículo</button>
  </div>;
}

export function MotulPicker({ onSelect }: { onSelect: (vehicle: MotulVehicleSelection) => void }) {
  const [open, setOpen] = useState(false);
  return <details className="motul-picker" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Selecionar veículo no Guia Motul</summary>
    {open && <MotulOptions onSelect={vehicle => { onSelect(vehicle); setOpen(false); }}/>}
  </details>;
}
