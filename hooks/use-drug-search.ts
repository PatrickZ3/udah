"use client";

import { useEffect, useState } from "react";
import type { DrugMatch } from "@/lib/drugs/dpd";

type SearchState = { status: "idle" | "loading" | "done" | "error"; matches: DrugMatch[]; error?: string };

const DEBOUNCE_MS = 300;

/** Health Canada products matching what's typed (3+ letters or a DIN), via /api/drugs. */
export function useDrugSearch(query: string, enabled: boolean): SearchState {
  const [state, setState] = useState<SearchState>({ status: "idle", matches: [] });
  const q = query.trim();
  const active = enabled && q.length >= 3;

  useEffect(() => {
    if (!active) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      setState((s) => ({ ...s, status: "loading" }));
      try {
        const res = await fetch(`/api/drugs?${new URLSearchParams({ q })}`, { signal: abort.signal });
        const body = (await res.json()) as { matches?: DrugMatch[]; error?: string };
        setState(res.ok ? { status: "done", matches: body.matches ?? [] } : { status: "error", matches: [], error: body.error });
      } catch {
        if (!abort.signal.aborted) setState({ status: "error", matches: [], error: "Couldn't reach Health Canada. Enter it manually." });
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [q, active]);

  return active ? state : { status: "idle", matches: [] };
}
