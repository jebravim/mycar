"use client";

import { useEffect, useRef, useState } from "react";
import type { WorkshopSheet } from "@/lib/maintenance-history-pdf";

export function WorkshopSheetDialog({ sheet, onClose }: { sheet: WorkshopSheet; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [prepared, setPrepared] = useState<{ selection: string[]; file: File }>();
  const [error, setError] = useState("");

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    let active = true;
    setError("");
    const chosen = { ...sheet };
    for (const field of excluded) delete chosen[field as keyof WorkshopSheet];
    import("@/lib/maintenance-history-pdf").then(({ workshopSheetPdf }) => workshopSheetPdf(chosen)).then(data => {
      if (active) setPrepared({ selection: excluded, file: new File([new Uint8Array(data)], "ficha-oficina-mycar.pdf", { type: "application/pdf" }) });
    }).catch(() => { if (active) setError("Não foi possível preparar a ficha. Feche e tente novamente."); });
    return () => { active = false; };
  }, [sheet, excluded]);

  const file = prepared?.selection === excluded ? prepared.file : undefined;
  const fields = [
    { id: "vehicle", label: "Modelo do carro", visible: Boolean(sheet.vehicle) },
    { id: "date", label: "Data prevista", visible: Boolean(sheet.date) },
    { id: "mileage", label: "Quilometragem prevista", visible: Boolean(sheet.mileage) },
    { id: "notes", label: "Observações sobre o serviço", visible: Boolean(sheet.notes) },
    { id: "parts", label: "Peças que tenho e peças que faltam", visible: Boolean(sheet.parts?.length) },
    { id: "estimate", label: "Estimativa de gasto", visible: sheet.estimate !== undefined },
  ];

  function download() {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  async function share() {
    if (!file) return;
    if (!navigator.canShare?.({ files: [file] })) { download(); return; }
    try { await navigator.share({ files: [file] }); }
    catch (failure) {
      if (!(failure instanceof DOMException && failure.name === "AbortError")) download();
    }
  }

  return <dialog ref={dialog} className="garage-settings-dialog" aria-labelledby="workshop-sheet-heading" onClose={onClose}>
    <section className="garage-settings-content workshop-sheet">
      <header className="garage-settings-header">
        <h2 id="workshop-sheet-heading">Ficha para oficina</h2>
        <button type="button" className="ghost-button dialog-close" aria-label="Fechar" onClick={() => dialog.current?.close()}>×</button>
      </header>
      <strong>{sheet.title}</strong>
      <fieldset>
        <legend>Escolha o que incluir no PDF</legend>
        {fields.filter(field => field.visible).map(field => <label key={field.id}>
          <input type="checkbox" checked={!excluded.includes(field.id)} onChange={event => {
            const checked = event.target.checked;
            setExcluded(current => checked ? current.filter(id => id !== field.id) : [...current, field.id]);
          }}/>{field.label}
        </label>)}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="community-head-actions">
        <button type="button" className="primary-button" disabled={!file} onClick={share}>Compartilhar PDF</button>
        <button type="button" className="ghost-button" disabled={!file} onClick={download}>Baixar PDF</button>
      </div>
    </section>
  </dialog>;
}
