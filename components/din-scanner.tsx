"use client";

import { Flashlight, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createWorker, type Worker } from "tesseract.js";
import { readLines, type ReadLine } from "@/lib/scan/din";

type Status = "starting" | "ready" | "reading" | "review" | "no-camera";
type TorchCapabilities = MediaTrackCapabilities & { torch?: boolean };
type Frame = { w: number; h: number };

// Big enough for small label print, small enough for a quick read on a phone.
const MAX_FRAME_WIDTH = 1600;
const focusRing = "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#9FE1CB]";
const textLink = `flex min-h-11 items-center font-bold text-[#9FE1CB] underline underline-offset-4 ${focusRing}`;

/**
 * Camera + in-browser OCR for the DIN (core rule 11, decision Z). A tap freezes one frame
 * on a canvas, tesseract reads it in a Web Worker, and every line it read is highlighted
 * over the photo with the DIN in green; the user can pick another number or retake.
 * The canvas is wiped on Use, Retake and leaving. Nothing is uploaded: tesseract's files
 * come from our own /tesseract/ (scripts/copy-tesseract.mjs).
 */
export function DinScanner() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const worker = useRef<Promise<Worker> | null>(null);
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  const [torch, setTorch] = useState(false);
  const [status, setStatus] = useState<Status>("starting");
  const [frame, setFrame] = useState<Frame | null>(null);
  const [lines, setLines] = useState<ReadLine[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);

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

  function wipe() {
    if (canvas.current) canvas.current.width = 0; // discard the photo
    setFrame(null);
    setLines([]);
    setChosen(null);
  }

  async function capture() {
    const v = video.current;
    const c = canvas.current;
    if (!v || !c || !v.videoWidth || status !== "ready") return;
    const scale = Math.min(1, MAX_FRAME_WIDTH / v.videoWidth);
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    setFrame({ w: c.width, h: c.height });
    setStatus("reading");
    try {
      const { data } = await (await worker.current!).recognize(c, {}, { text: true, blocks: true });
      const read = readLines((data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)));
      setLines(read.lines);
      setChosen(read.best);
    } catch {
      setLines([]);
    }
    setStatus("review");
  }

  function retake() {
    wipe();
    setStatus("ready");
  }

  function use(din: string) {
    wipe();
    router.push(`/medications/scan?din=${din}`);
  }

  async function toggleTorch() {
    await track?.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).catch(() => {});
    setTorch(!torch);
  }

  const hasTorch = Boolean((track?.getCapabilities?.() as TorchCapabilities | undefined)?.torch);
  const numbers = [...new Set(lines.flatMap((l) => (l.din ? [l.din] : [])))];
  const message = {
    starting: "Starting the camera…",
    ready: "Hold the label flat, with the DIN in view. Then tap the button.",
    reading: "Reading the label…",
    review: chosen
      ? "DIN found. Wrong number? Tap the right one."
      : numbers.length
        ? "Which one is the DIN? Tap it, or retake closer."
        : "Couldn't find a DIN. Retake closer, with the DIN in view.",
    "no-camera": "The camera isn't available. Allow camera access in your browser, or type the DIN instead.",
  }[status];

  return (
    <section aria-labelledby="scan-title" className="flex flex-col overflow-hidden rounded-card bg-[#101814] text-white">
      <div className="flex items-center justify-between px-3 pt-3">
        <Link href="/medications?add=1" aria-label="Close scanner" className={`flex size-11 items-center justify-center rounded-full ${focusRing}`}>
          <X className="size-6" aria-hidden="true" />
        </Link>
        <h1 id="scan-title" className="text-lg font-bold">Scan the DIN</h1>
        {hasTorch ? (
          <button type="button" onClick={toggleTorch} aria-pressed={torch} aria-label="Flashlight" className={`flex size-11 items-center justify-center rounded-full ${focusRing}`}>
            <Flashlight className={`size-6 ${torch ? "fill-current" : ""}`} aria-hidden="true" />
          </button>
        ) : (
          <span className="size-11" />
        )}
      </div>
      <p className="mx-6 mt-1 mb-3 text-center text-[#DCE8E3]">Point your camera at the DIN on your pharmacy label or the medicine box.</p>

      <div className="relative mx-4 aspect-[3/4] max-h-[55vh] overflow-hidden rounded-[20px] bg-[#2A332E] [container-type:size] md:aspect-video">
        <video ref={video} autoPlay playsInline muted className="size-full object-cover" aria-hidden="true" />
        {/* The frozen photo, scaled like the video's object-cover so highlights land on the text. */}
        <div
          aria-hidden="true"
          className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 ${frame ? "" : "hidden"}`}
          style={frame ? { aspectRatio: `${frame.w} / ${frame.h}`, width: `max(100cqw, calc(100cqh * ${frame.w / frame.h}))` } : undefined}
        >
          <canvas ref={canvas} className="size-full" />
          <div className="absolute inset-0 bg-[#101814]/55" />
          {status === "reading" && <div className="absolute inset-x-0 h-[15%] bg-gradient-to-b from-transparent via-[#5DCAA5]/40 to-transparent motion-safe:animate-scan-sweep" />}
          {frame &&
            lines.map((l, i) => (
              <span
                key={i}
                onClick={l.din ? () => setChosen(l.din) : undefined}
                className={`absolute rounded-sm bg-white/25 shadow-[0_1px_6px_rgb(0_0_0/0.35)] backdrop-brightness-[2.2] backdrop-contrast-125 ${
                  l.din ? (l.din === chosen ? "bg-[#5DCAA5]/30 outline-3 outline-[#5DCAA5]" : "cursor-pointer outline-2 outline-white outline-dashed") : ""
                }`}
                style={{
                  left: `${((l.bbox.x0 - 4) / frame.w) * 100}%`,
                  top: `${((l.bbox.y0 - 4) / frame.h) * 100}%`,
                  width: `${((l.bbox.x1 - l.bbox.x0 + 8) / frame.w) * 100}%`,
                  height: `${((l.bbox.y1 - l.bbox.y0 + 8) / frame.h) * 100}%`,
                }}
              />
            ))}
        </div>
        <p role="status" className="absolute top-4 left-1/2 w-max max-w-[90%] -translate-x-1/2 rounded-2xl bg-[#101814]/85 px-3.5 py-2 text-center text-sm font-bold text-[#9FE1CB]">
          {message}
        </p>
      </div>

      <div className="flex flex-col items-center gap-3 px-6 pt-5 pb-6">
        {status === "review" ? (
          <>
            {numbers.length > 1 && (
              <div role="group" aria-label="Numbers found on the label" className="flex flex-wrap justify-center gap-2">
                {numbers.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={n === chosen}
                    onClick={() => setChosen(n)}
                    className={`min-h-11 rounded-full border-2 px-4 font-mono font-bold ${n === chosen ? "border-[#5DCAA5] bg-[#5DCAA5]/20" : "border-white/40"} ${focusRing}`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
            {chosen && (
              <button type="button" onClick={() => use(chosen)} className={`min-h-12 w-full rounded-control bg-[#5DCAA5] px-5 text-lg font-bold text-[#08221A] ${focusRing}`}>
                Use DIN {chosen}
              </button>
            )}
            <button type="button" onClick={retake} className={textLink}>
              Retake
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={capture}
              disabled={status !== "ready"}
              aria-label="Take photo"
              className={`flex size-19 items-center justify-center rounded-full border-4 border-white disabled:opacity-40 ${focusRing}`}
            >
              <span className="size-15 rounded-full bg-white" />
            </button>
            <WhereIsTheDin />
          </>
        )}
        <Link href="/medications?add=1" className={textLink}>
          Type the DIN instead
        </Link>
        <p className="text-center text-sm text-[#B8C7C0]">The photo is read on this phone and deleted right away. It&rsquo;s never uploaded.</p>
      </div>
    </section>
  );
}

/** A sample label, for people who've never looked for a DIN. */
function WhereIsTheDin() {
  return (
    <details className="w-full max-w-sm text-center">
      <summary className={`mx-auto flex min-h-11 w-max cursor-pointer items-center font-bold text-[#9FE1CB] underline underline-offset-4 ${focusRing}`}>Where&rsquo;s the DIN?</summary>
      <div className="mt-2 flex flex-col gap-3 text-left">
        <div aria-hidden="true" className="-rotate-2 rounded-lg bg-[#E9E4D6] p-3 font-mono text-sm leading-snug text-[#2A2720]">
          <p>Rx 1234567 · Dr. A. Smith</p>
          <p className="font-bold">MEDICINE NAME 20 MG</p>
          <p>Take 1 tablet daily</p>
          <p className="mt-1 w-max rounded-md px-1 font-bold outline-3 outline-[#5DCAA5]">DIN 02XXXXXX</p>
        </div>
        <p className="text-[#DCE8E3]">Look for &ldquo;DIN&rdquo; and 8 digits, usually near the drug name or barcode.</p>
      </div>
    </details>
  );
}
