"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { useUrlModal } from "@/hooks/use-url-modal";

/**
 * Presentational modal on a native <dialog>: showModal() gives focus trapping, Esc to
 * close, inert background and a ::backdrop for free. Bottom sheet on phones, centred
 * dialog on desktop. Its only behaviour is "open on mount, call onClose".
 */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const shown = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    shown.current = true;
    // Next keeps a page mounted but hidden after a link leaves it (React Activity), which runs this
    // cleanup. A modal dialog left open would make the next page inert, so close it, and ignore the
    // close event that follows: the URL param must stay so Back reopens it. The browser fires that
    // event later, as a separate task, so the onClose check below also needs the dialog to be shut.
    return () => {
      shown.current = false;
      dialog?.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Still open = a stale event from a close we undid (StrictMode remounts the effect in dev).
      onClose={() => shown.current && !ref.current?.open && onClose()}
      // A click on the dialog element itself (not its content) is a click on the backdrop.
      onClick={(e) => e.target === ref.current && onClose()}
      className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[92dvh] w-full max-w-none overflow-x-hidden overflow-y-auto rounded-t-[20px] bg-background p-0 text-ink backdrop:bg-ink/40 md:inset-0 md:m-auto md:h-fit md:max-w-xl md:rounded-card"
    >
      <div className="flex flex-col gap-5 px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:p-6">
        <header className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-xl font-bold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-11 shrink-0 items-center justify-center rounded-control hover:bg-surface-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <X className="size-6" aria-hidden="true" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** A Modal opened by a search param; closing removes the param from the URL. */
export function UrlModal({ param, extra, title, children }: { param: string; extra?: string[]; title: string; children: React.ReactNode }) {
  const { close } = useUrlModal(param, extra);
  return (
    <Modal title={title} onClose={close}>
      {children}
    </Modal>
  );
}
