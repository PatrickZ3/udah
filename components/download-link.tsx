"use client";

import { useState } from "react";
import { isStandalone } from "@/lib/push-client";

/**
 * A download link. Opened from the iPhone Home Screen, a plain download shows the file full screen
 * with no way back to the app, so there the file goes through the share sheet (Save to Files, AirDrop…)
 * instead. Everywhere else the browser downloads it as usual.
 */
export function DownloadLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  // Safari may refuse share() after the fetch (the tap is "used up"); then the next tap shares the ready file.
  const [ready, setReady] = useState<File | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  async function share(file: File) {
    try {
      await navigator.share({ files: [file] });
      setReady(null);
    } catch (e) {
      if (e instanceof DOMException && e.name === "NotAllowedError") return setReady(file);
      setReady(null); // AbortError: the sheet was closed, nothing to do
    }
  }

  async function onClick(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!isStandalone() || typeof navigator.canShare !== "function") return; // normal download
    e.preventDefault();
    if (ready) return share(ready);
    setState("busy");
    try {
      const res = await fetch(href);
      if (!res.ok) throw new Error(String(res.status));
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "udah-file";
      const file = new File([await res.blob()], name, { type: res.headers.get("content-type") ?? "" });
      setState("idle");
      if (!navigator.canShare({ files: [file] })) return void (window.location.href = href);
      await share(file);
    } catch {
      setState("failed");
    }
  }

  return (
    <>
      <a href={href} download onClick={onClick} aria-busy={state === "busy"} className={className}>
        {state === "busy" ? "Preparing…" : ready ? "Tap again to save" : children}
      </a>
      {state === "failed" && <p role="alert" className="text-warning-ink">Couldn&apos;t prepare the file. Try again.</p>}
    </>
  );
}
