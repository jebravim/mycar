"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { LocalizedError } from "@/app/localized-error";

export function DashboardFormDialog({ title, values, busy, saveDisabled = false, error, submitText, onDismiss, onSubmit, children }: {
  title: string; values: object; busy: boolean; saveDisabled?: boolean; error: string; submitText: string;
  onDismiss: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const continueButton = useRef<HTMLButtonElement>(null);
  const lastField = useRef<HTMLElement>(null);
  const titleId = useId();
  const signature = JSON.stringify(values);
  const initialSignature = useRef(signature);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (confirmDiscard) continueButton.current?.focus({ preventScroll: true });
  }, [confirmDiscard]);

  function dismiss() {
    if (busy) return;
    if (signature === initialSignature.current) onDismiss();
    else setConfirmDiscard(true);
  }

  function continueEditing() {
    setConfirmDiscard(false);
    (lastField.current ?? closeButton.current)?.focus();
  }

  return <dialog ref={dialog} className="dashboard-form-dialog" aria-labelledby={titleId} onCancel={event => {
    event.preventDefault();
    if (confirmDiscard) continueEditing();
    else dismiss();
  }}>
    <form className="modal" onFocus={event => {
      if (event.target.matches("input, textarea, select")) lastField.current = event.target;
    }} onSubmit={event => {
      if (confirmDiscard || busy || saveDisabled) event.preventDefault();
      else onSubmit(event);
    }}>
      <div className="modal-head">
        <h2 id={titleId}>{title}</h2>
        <button ref={closeButton} type="button" aria-label="Fechar" disabled={busy} onClick={dismiss}>×</button>
      </div>
      {children}
      <footer className="dashboard-form-footer">
        {confirmDiscard ? <>
          <strong role="status">Descartar as alterações deste formulário?</strong>
          <div className="modal-actions">
            <button ref={continueButton} type="button" className="primary-button" onClick={continueEditing}>Continuar editando</button>
            <button type="button" className="ghost-button" onClick={onDismiss}>Descartar</button>
          </div>
        </> : <>
          {error && <p className="form-error" role="alert"><LocalizedError message={error}/></p>}
          <div className="modal-actions">
            <button type="button" className="ghost-button" disabled={busy} onClick={dismiss}>Cancelar</button>
            <button className="primary-button" disabled={busy || saveDisabled}>{submitText}</button>
          </div>
        </>}
      </footer>
    </form>
  </dialog>;
}
