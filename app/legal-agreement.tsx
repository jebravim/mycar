"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export type AgreementDocuments = { terms: ReactNode; notice: ReactNode };
type DocumentKind = keyof AgreementDocuments;

export function LegalAgreement({ documents }: { documents: AgreementDocuments }) {
  const [activeDocument, setActiveDocument] = useState<DocumentKind | null>(null);
  const [read, setRead] = useState({ terms: false, notice: false });
  const dialog = useRef<HTMLDialogElement>(null);
  const reader = useRef<HTMLDivElement>(null);
  const label = useId();

  useEffect(() => {
    if (!activeDocument || !dialog.current) return;
    dialog.current.showModal();
    reader.current?.focus();
  }, [activeDocument]);

  function closeDocument() {
    setActiveDocument(null);
    dialog.current?.close();
  }

  function confirmReading() {
    if (!activeDocument) return;
    setRead(current => ({ ...current, [activeDocument]: true }));
    closeDocument();
  }

  return <fieldset className="legal-checkboxes">
    <legend>Termos e privacidade</legend>
    <p>Abra cada documento e confirme a leitura. Depois, marque as duas caixas.</p>
    <button type="button" className="ghost-button" onClick={() => setActiveDocument("terms")}>
      {read.terms ? "Reabrir Termos de Uso" : "Ler Termos de Uso"}
    </button>
    <label className="legal-choice">
      <input type="checkbox" name="terms" disabled={!read.terms} required />
      <span>Aceito os Termos de Uso e declaro ter 18 anos ou mais.</span>
    </label>
    <button type="button" className="ghost-button" onClick={() => setActiveDocument("notice")}>
      {read.notice ? "Reabrir Aviso de Privacidade" : "Ler Aviso de Privacidade"}
    </button>
    <label className="legal-choice">
      <input type="checkbox" name="notice" disabled={!read.notice} required />
      <span>Confirmo a leitura do Aviso de Privacidade.</span>
    </label>
    {read.terms && <input type="hidden" name="terms-read" value="yes" />}
    {read.notice && <input type="hidden" name="notice-read" value="yes" />}
    <dialog ref={dialog} className="legal-reader" aria-labelledby={label}
      onCancel={event => { event.preventDefault(); closeDocument(); }}>
      {activeDocument && <>
        <header className="legal-reader-header">
          <strong id={label}>{activeDocument === "terms" ? "Termos de Uso" : "Aviso de Privacidade"}</strong>
          <button type="button" className="ghost-button dialog-close" aria-label="Fechar" onClick={closeDocument}>×</button>
        </header>
        <div ref={reader} tabIndex={0} className="legal-content legal-reader-body">
          {documents[activeDocument]}
          <button type="button" className="primary-button" onClick={confirmReading}>Confirmar que li</button>
        </div>
      </>}
    </dialog>
  </fieldset>;
}
