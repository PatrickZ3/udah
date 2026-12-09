"use client";

import { useEffect, useRef, useState } from "react";
import { Disclaimer } from "@/components/disclaimer";
import { clearNavSlide, peekNavSlide } from "@/lib/nav-slide";
import { cn } from "@/lib/utils";

// Wait at most this long for a page's content before showing it anyway.
const MAX_HOLD_MS = 1500;

// Remounts on each page change (not on ?search changes, so URL modals don't remount the page).
// After a main-nav click the page stays hidden until its Suspense content has replaced the
// <Loading> fallback, then slides in whole, so nothing pops in after the slide. The disclaimer
// lives here, not in the layout, so it moves with the page instead of jumping down as content
// arrives. motion-safe: only; with reduced motion the page shows straight away, as before.
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  // Peek, then clear in an effect: StrictMode runs initializers twice, so clearing here would lose it.
  const [from] = useState(peekNavSlide);
  const [ready, setReady] = useState(from === null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    clearNavSlide();
    if (from === null || !ref.current) return;
    const el = ref.current;
    let frame = 0;
    const check = () => {
      if (el.querySelector("[data-loading]")) return;
      // Next frame: the content is laid out before the slide starts.
      frame = requestAnimationFrame(() => setReady(true));
      stop();
    };
    const observer = new MutationObserver(check);
    const timer = setTimeout(() => setReady(true), MAX_HOLD_MS);
    const stop = () => {
      observer.disconnect();
      clearTimeout(timer);
    };
    observer.observe(el, { childList: true, subtree: true });
    check();
    return () => {
      stop();
      cancelAnimationFrame(frame);
    };
  }, [from]);

  return (
    // Same gap as <main>. overflow-x-clip hides the 48 px start offset; the margin keeps focus rings.
    <div
      ref={ref}
      className={cn(
        "flex min-w-0 flex-1 flex-col gap-[18px] overflow-x-clip [overflow-clip-margin:8px]",
        !ready && "motion-safe:opacity-0",
        ready && from === "right" && "motion-safe:animate-slide-from-right",
        ready && from === "left" && "motion-safe:animate-slide-from-left",
      )}
    >
      {children}
      {/* Desktop: centred at the bottom of the content area. */}
      <Disclaimer className="lg:text-center" />
    </div>
  );
}
