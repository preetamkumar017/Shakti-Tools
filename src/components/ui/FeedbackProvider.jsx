import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

/**
 * App-wide toast + confirm dialog (replaces blocking window.alert / window.confirm).
 *
 *   const toast = useToast();      toast('Saved');  toast('Failed', 'error');
 *   const confirm = useConfirm();  if (await confirm({ title, message, confirmLabel, danger })) …
 */

const FeedbackContext = createContext(null);

const TOAST_ICON = { success: '✅', info: 'ℹ️', error: '⚠️' };

export function FeedbackProvider({ children }) {
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);
  const toastTimer = useRef(null);

  const showToast = useCallback((message, type = 'success') => {
    clearTimeout(toastTimer.current);
    setToast({ message, type, key: Date.now() });
    toastTimer.current = setTimeout(() => setToast(null), type === 'error' ? 6000 : 3200);
  }, []);

  const askConfirm = useCallback(
    (opts) =>
      new Promise((resolve) => {
        setDialog({ confirmLabel: 'Confirm', cancelLabel: 'Cancel', ...opts, resolve });
      }),
    []
  );

  const close = (result) => {
    dialog?.resolve(result);
    setDialog(null);
  };

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  return (
    <FeedbackContext.Provider value={{ showToast, askConfirm }}>
      {children}
      {dialog && <ConfirmDialog dialog={dialog} onClose={close} />}
      {toast && (
        <div className="toast-container print-hide" role="status" aria-live="polite">
          <div key={toast.key} className={`toast toast-${toast.type}`}>
            <span aria-hidden="true">{TOAST_ICON[toast.type] || TOAST_ICON.info}</span>
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}

function ConfirmDialog({ dialog, onClose }) {
  const confirmRef = useRef(null);
  useEffect(() => {
    confirmRef.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const message = Array.isArray(dialog.message) ? dialog.message : [dialog.message];

  return (
    // Backdrop click is a mouse shortcut; keyboard users have Escape and the Cancel button.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div className="modal-overlay active print-hide" onClick={(e) => e.target === e.currentTarget && onClose(false)}>
      <div className="modal-dialog confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
        <div className="modal-header">
          <h3 id="confirm-title">{dialog.title || 'Please confirm'}</h3>
        </div>
        <div className="modal-body">
          {message.filter(Boolean).map((m, i) => (
            <p key={i} className="confirm-line">{m}</p>
          ))}
        </div>
        <div className="modal-footer">
          {!dialog.hideCancel && (
            <button type="button" className="btn btn-secondary" onClick={() => onClose(false)}>
              {dialog.cancelLabel}
            </button>
          )}
          <button
            type="button"
            ref={confirmRef}
            className={`btn ${dialog.danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={() => onClose(true)}
          >
            {dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function useFeedback() {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('FeedbackProvider is missing');
  return ctx;
}

export const useToast = () => useFeedback().showToast;
export const useConfirm = () => useFeedback().askConfirm;
