"use client";

import { useState, type ChangeEvent } from "react";
import { preparePhotoAsJpeg } from "@/lib/car-photo";
import { appErrorText } from "@/lib/app-errors";
import { useErrorLanguage } from "./use-error-language";
import { maxReceiptBytes, type ServicePart, type ServiceReceipt } from "@/lib/maintenance-details";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const receiptImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export function ServicePartPicker({ parts, selected, onSelect, completing = false }: {
  parts: ServicePart[]; selected: string[]; onSelect: (ids: string[]) => void; completing?: boolean;
}) {
  if (!parts.length) return null;
  const toBuy = parts.filter(part => selected.includes(part.id) && !part.owned);
  const cost = toBuy.reduce((total, part) => total + Math.round(part.price * 100), 0) / 100;

  return <fieldset className="service-part-picker">
    <legend>{completing ? "Quais peças você usou?" : "Peças para este serviço"}</legend>
    <div className="service-part-options">
      {parts.map(part => <label key={part.id}>
        <input type="checkbox" checked={selected.includes(part.id)} onChange={event =>
          onSelect(event.target.checked ? [...selected, part.id] : selected.filter(id => id !== part.id))}/>
        <span><strong>{part.name}</strong><small>{part.owned ? "Já tenho" : "Falta comprar"}
          {part.priceRecorded ? ` · ${currency.format(part.price)}` : " · Preço não registrado"}</small></span>
      </label>)}
    </div>
    {!completing && selected.length > 0 && <p className="service-part-total">
      {toBuy.length ? `${toBuy.length} a comprar · ${currency.format(cost)}${toBuy.some(part => !part.priceRecorded) ? " em valores registrados" : ""}`
        : "Você já tem todas as peças selecionadas."}
    </p>}
  </fieldset>;
}

export function ServiceReceipts({ serviceId, receipts, onAdded, onRemoved }: {
  serviceId: string; receipts: ServiceReceipt[]; onAdded: (receipt: ServiceReceipt) => void; onRemoved: (id: string) => void;
}) {
  const language = useErrorLanguage();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy) return;
    const convertPhoto = file.type.startsWith("image/") && (file.size > maxReceiptBytes || !receiptImageTypes.has(file.type));
    if (!convertPhoto && file.size > maxReceiptBytes) { setMessage(appErrorText("Escolha um PDF de até 2,5 MB.", language)); return; }
    setBusy(true);
    setMessage("");
    const data = new FormData();
    data.set("serviceId", serviceId);
    try {
      if (convertPhoto) {
        const photo = await preparePhotoAsJpeg(file, maxReceiptBytes);
        const blob = await (await fetch(photo)).blob();
        data.set("file", blob, file.name.replace(/\.[^.]+$/, "") + ".jpg");
      } else {
        data.set("file", file);
      }
      const response = await fetch("/api/maintenance/receipts", { method: "POST", body: data });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Não foi possível anexar o comprovante.");
      onAdded(result);
      setMessage("Comprovante anexado.");
    } catch (error) {
      setMessage(appErrorText(error instanceof Error ? error.message : "Não foi possível anexar o comprovante.", language));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (busy || !window.confirm("Remover este comprovante?")) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/maintenance/receipts?id=" + encodeURIComponent(id), { method: "DELETE" });
      if (!response.ok) throw new Error("Não foi possível remover o comprovante.");
      onRemoved(id);
      setMessage("Comprovante removido.");
    } catch (error) {
      setMessage(appErrorText(error instanceof Error ? error.message : "Não foi possível remover o comprovante.", language));
    } finally {
      setBusy(false);
    }
  }

  return <details className="service-receipts">
    <summary>Comprovantes{receipts.length > 0 && ` (${receipts.length})`}</summary>
    {receipts.length > 0 && <ul>{receipts.map(receipt => <li key={receipt.id}>
      <a href={`/api/maintenance/receipts?id=${encodeURIComponent(receipt.id)}`}>{receipt.filename}</a>
      <button type="button" className="ghost-button" disabled={busy} aria-label={`Remover ${receipt.filename}`}
        onClick={() => remove(receipt.id)}>Remover</button>
    </li>)}</ul>}
    <label className="ghost-button file-button">
      {busy ? "Aguarde…" : "Anexar comprovante"}
      <input type="file" className="photo-file-input" accept="application/pdf,image/*"
        disabled={busy} onChange={upload}/>
    </label>
    <small>Fotos ou PDF de até 2,5 MB.</small>
    {message && <p role="status">{message}</p>}
  </details>;
}
