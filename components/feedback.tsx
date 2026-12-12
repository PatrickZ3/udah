"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

// App-wide feedback state: the one toast slot and which doses were just marked taken
// (so their check can animate after the server re-renders the card). Behaviour lives
// here; <Toast> below is the only markup, so a v0 design can restyle it freely.

export type ToastAction = { label: string; onClick: () => void };
type ToastState = { id: number; message: string; action?: ToastAction };

type Feedback = {
  showToast: (message: string, action?: ToastAction) => void;
  recentlyTaken: ReadonlySet<string>;
  markRecentlyTaken: (occurrenceId: string) => void;
  forgetTaken: (occurrenceId: string) => void;
};

const FeedbackContext = createContext<Feedback | null>(null);

export function useFeedback(): Feedback {
  const value = useContext(FeedbackContext);
  if (!value) throw new Error("useFeedback must be used inside <FeedbackProvider>");
  return value;
}

const TOAST_MS = 5000;
const ANIMATION_MS = 1500;

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const [recentlyTaken, setRecentlyTaken] = useState<ReadonlySet<string>>(new Set());

  const hideToast = useCallback(() => setToast(null), []);
  const showToast = useCallback((message: string, action?: ToastAction) => {
    setToast({ id: Date.now(), message, action });
  }, []);

  const forgetTaken = useCallback((id: string) => {
    setRecentlyTaken((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  const markRecentlyTaken = useCallback(
    (id: string) => {
      setRecentlyTaken((prev) => new Set(prev).add(id));
      setTimeout(() => forgetTaken(id), ANIMATION_MS);
    },
    [forgetTaken],
  );

  return (
    <FeedbackContext.Provider value={{ showToast, recentlyTaken, markRecentlyTaken, forgetTaken }}>
      {children}
      {/* Always mounted so screen readers announce new messages (role="status"). */}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[max(6.5rem,calc(5rem+env(safe-area-inset-bottom)))] z-50 flex justify-center px-5 md:bottom-8">
        {toast && <Toast key={toast.id} toast={toast} onDone={hideToast} />}
      </div>
    </FeedbackContext.Provider>
  );
}

/** Auto-dismisses after 5 s; hovering or focusing it pauses the timer (time to reach Undo). */
function Toast({ toast, onDone }: { toast: ToastState; onDone: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(onDone, TOAST_MS);
  }, [onDone]);
  const pause = () => clearTimeout(timer.current);

  useEffect(() => {
    start();
    return () => clearTimeout(timer.current);
  }, [start]);

  return (
    <div
      onMouseEnter={pause}
      onMouseLeave={start}
      onFocus={pause}
      onBlur={start}
      className="pointer-events-auto flex w-full max-w-sm items-center justify-between gap-4 rounded-control bg-ink px-4 py-2 text-white shadow-lg motion-safe:animate-toast-in"
    >
      <span>{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action!.onClick();
            onDone();
          }}
          className="min-h-11 px-2 font-bold underline underline-offset-4"
        >
          {toast.action.label}
        </button>
      )}
    </div>
  );
}
