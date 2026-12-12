"use client";

import { Flashlight, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createWorker, type Worker } from "tesseract.js";
import { findDin } from "@/lib/scan/din";

type Status = "starting" | "ready" | "reading" | "no-din" | "no-camera";
type TorchCapabilities = MediaTrackCapabilities & { torch?: boolean };

const MESSAGES: Record<Status, string> = {
  starting: "Starting the camera…",
  ready: "Fit the DIN inside the box, then tap the button.",
  reading: "Reading the label…",
  "no-din": "Couldn't find a DIN. Move closer, add light, and try again.",
  "no-camera": "The camera isn't available. Allow camera access in your browser, or type the DIN instead.",
};

/**
 * Camera + in-browser OCR for the DIN (core rule 11). One frame is copied to an
 * off-screen canvas, read by tesseract in a Web Worker, then wiped. Nothing is uploaded:
 * tesseract's files come from our own /tesseract/ (scripts/copy-tesseract.mjs).
 */
export function DinScanner() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const worker = useRef<Promise<Worker> | null>(null);
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  const [torch, setTorch] = useState(false);
  const [status, setStatus] = useState<Status>("starting");

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    // Load OCR while the camera starts, so the first tap is quick.
    worker.current = createWorker("eng", 1, { workerPath: "/tesseract/worker.min.js", corePath: "/tesseract", langPath: "/tesseract" });
    (async () => {
      try {
        // mediaDevices is missing over plain HTTP, so this throws there too.
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } }, audio: false });
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        video.current!.srcObject = s;
        setTrack(s.getVideoTracks()[0] ?? null);
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("no-camera");
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      worker.current?.then((w) => w.terminate());
    };
  }, []);

  async function capture() {
    const v = video.current;
    if (!v || !v.videoWidth || status === "reading") return;
    setStatus("reading");
    // Only the middle band, where the guide box is: faster OCR and fewer stray numbers.
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = Math.round(v.videoHeight * 0.4);
    canvas.getContext("2d")!.drawImage(v, 0, v.videoHeight * 0.3, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    try {
      const { data } = await (await worker.current!).recognize(canvas);
      const din = findDin(data.text);
      if (din) return router.push(`/medications/scan?din=${din}`);
      setStatus("no-din");
    } catch {
      setStatus("no-din");
    } finally {
      canvas.width = 0; // discard the photo right away
    }
  }

  async function toggleTorch() {
    await track?.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).catch(() => {});
    setTorch(!torch);
  }

  const hasTorch = Boolean((track?.getCapabilities?.() as TorchCapabilities | undefined)?.torch);

  return (
    <section aria-labelledby="scan-title" className="flex flex-col overflow-hidden rounded-card bg-[#101814] text-white">
      <div className="flex items-center justify-between px-3 pt-3">
        <Link href="/medications?add=1" aria-label="Close scanner" className="flex size-11 items-center justify-center rounded-full focus-visible:ring-3 focus-visible:ring-[#9FE1CB]">
          <X className="size-6" aria-hidden="true" />
        </Link>
        <h1 id="scan-title" className="text-lg font-bold">Scan the DIN</h1>
        {hasTorch ? (
          <button type="button" onClick={toggleTorch} aria-pressed={torch} aria-label="Flashlight" className="flex size-11 items-center justify-center rounded-full focus-visible:ring-3 focus-visible:ring-[#9FE1CB]">
            <Flashlight className={`size-6 ${torch ? "fill-current" : ""}`} aria-hidden="true" />
          </button>
        ) : (
          <span className="size-11" />
        )}
      </div>
      <p className="mx-6 mt-1 mb-3 text-center text-[#DCE8E3]">Point your camera at the DIN on your pharmacy label or the medicine box.</p>

      <div className="relative mx-4 aspect-[3/4] max-h-[55vh] overflow-hidden rounded-[20px] bg-[#2A332E] md:aspect-video">
        <video ref={video} autoPlay playsInline muted className="size-full object-cover" aria-hidden="true" />
        {/* Matches the band capture() reads: the middle 40%. */}
        <div aria-hidden="true" className="absolute inset-x-4 top-[30%] h-[40%] rounded-xl border-3 border-[#5DCAA5]" />
        <p role="status" className="absolute top-4 left-1/2 w-max max-w-[90%] -translate-x-1/2 rounded-2xl bg-[#101814]/80 px-3.5 py-2 text-center text-sm font-bold text-[#9FE1CB]">
          {MESSAGES[status]}
        </p>
      </div>

      <div className="flex flex-col items-center gap-3 px-6 pt-5 pb-6">
        <button
          type="button"
          onClick={capture}
          disabled={status === "starting" || status === "reading" || status === "no-camera"}
          aria-label="Take photo"
          className="flex size-19 items-center justify-center rounded-full border-4 border-white focus-visible:ring-3 focus-visible:ring-[#9FE1CB] disabled:opacity-40"
        >
          <span className="size-15 rounded-full bg-white" />
        </button>
        <Link href="/medications?add=1" className="flex min-h-11 items-center font-bold text-[#9FE1CB] underline underline-offset-4">
          Type the DIN instead
        </Link>
        <p className="text-center text-sm text-[#B8C7C0]">The photo is read on this phone and deleted right away. It&rsquo;s never uploaded.</p>
      </div>
    </section>
  );
}
