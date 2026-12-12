"use client";

import { Camera, Flashlight, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createWorker, type Worker } from "tesseract.js";
import type { ReadLine } from "@/lib/scan/din";
import { readDin } from "@/lib/scan/read";

type Status = "starting" | "ready" | "reading" | "review" | "no-camera";
type TorchCapabilities = MediaTrackCapabilities & { torch?: boolean };
type Frame = { w: number; h: number };

const focusRing = "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#9FE1CB]";
const textLink = `flex min-h-11 items-center font-bold text-[#9FE1CB] underline underline-offset-4 ${focusRing}`;

/**
 * Camera + in-browser OCR for the DIN (core rule 11, decision Z). A tap freezes the frame
 * (or the camera app returns a photo), `readDin` reads it in a Web Worker, and the numbers
 * it found are outlined over the photo, the DIN in green; the user can pick another or retake.
 * Every canvas is wiped on Use, Retake and leaving. Nothing is uploaded: tesseract's files
 * come from our own /tesseract/ (scripts/copy-tesseract.mjs).
 * Full screen on phones, like a camera app, so the floating nav never covers the buttons.
 */
export function DinScanner() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const view = useRef<HTMLCanvasElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const worker = useRef<Promise<Worker> | null>(null);
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  const [torch, setTorch] = useState(false);
  const [status, setStatus] = useState<Status>("starting");
  const [frame, setFrame] = useState<Frame | null>(null);
  const [lines, setLines] = useState<ReadLine[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);

  // Hide the phone nav while open. Not CSS :has(): Next keeps left pages in the DOM (hidden
  // <Activity>), which kept the nav hidden after leaving. Effect cleanup runs when it's hidden.
  useEffect(() => {
    document.documentElement.dataset.scanner = "";
    return () => {
      delete document.documentElement.dataset.scanner;
    };
  }, []);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    // Load OCR while the camera starts, so the first tap is quick.
    worker.current = createWorker("eng", 1, { workerPath: "/tesseract/worker.min.js", corePath: "/tesseract", langPath: "/tesseract" });
    (async () => {
      try {
        // mediaDevices is missing over plain HTTP, so this throws there too. Ask for the
        // sharpest frames the camera has: small DINs need every pixel.
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } },
          audio: false,
        });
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
    if (view.current) view.current.width = 0; // discard the photo
    setFrame(null);
    setLines([]);
    setChosen(null);
  }

  async function read(source: CanvasImageSource, width: number, height: number) {
    const v = view.current!;
    setStatus("reading");
    try {
      const result = await readDin(await worker.current!, source, width, height, v);
      setFrame({ w: v.width, h: v.height });
      setLines(result.lines);
      setChosen(result.best ?? result.lines[0]?.din ?? null);
    } catch {
      setFrame(v.width ? { w: v.width, h: v.height } : null);
      setLines([]);
    }
    setStatus("review");
  }

  async function capture() {
    const v = video.current;
    if (!v || !v.videoWidth || status !== "ready") return;
    // Freeze a full-size copy first: the zoomed second read crops from it after the video moves on.
    const still = document.createElement("canvas");
    still.width = v.videoWidth;
    still.height = v.videoHeight;
    still.getContext("2d")!.drawImage(v, 0, 0);
    setFrame({ w: v.videoWidth, h: v.videoHeight });
    await read(still, still.width, still.height);
    still.width = 0;
  }

  // The phone's own camera app: tap to focus, zoom and a full-resolution photo. Still read here only.
  async function fromCameraApp(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // drop the file reference right away
    if (!file) return;
    wipe();
    try {
      const bitmap = await createImageBitmap(file);
      setFrame({ w: bitmap.width, h: bitmap.height });
      await read(bitmap, bitmap.width, bitmap.height);
      bitmap.close();
    } catch {
      setStatus("review");
    }
  }

  function retake() {
    wipe();
    setStatus(track ? "ready" : "no-camera");
  }

  function use(din: string) {
    wipe();
    router.push(`/medications/scan?din=${din}`);
  }

  async function toggleTorch() {
    // Only flip the state when the phone really switched the light, so aria-pressed stays true.
    await track?.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).then(() => setTorch(!torch), () => {});
  }

  const hasTorch = Boolean((track?.getCapabilities?.() as TorchCapabilities | undefined)?.torch);
  const numbers = [...new Set(lines.flatMap((l) => (l.din ? [l.din] : [])))];
  const message = {
    starting: "Starting the camera…",
    ready: "Get close: the DIN should fill about a third of the width. Then tap the button.",
    reading: "Reading the label…",
    review: chosen
      ? numbers.length > 1
        ? "DIN found. Wrong number? Tap the right one."
        : "DIN found. Check it matches your label."
      : "Couldn't find a DIN. Get closer, or try the camera app.",
    "no-camera": "The camera isn't available here. Use the camera app, or type the DIN instead.",
  }[status];

  return (
    <section
      aria-labelledby="scan-title"
      className="fixed inset-0 z-20 flex flex-col overflow-y-auto bg-[#101814] pt-[env(safe-area-inset-top)] pb-[max(1rem,env(safe-area-inset-bottom))] text-white md:static md:overflow-hidden md:rounded-card md:pt-0 md:pb-0"
    >
      <div className="flex items-center justify-between px-3 pt-2">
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

      <div className="relative mx-3 mt-2 min-h-64 flex-1 overflow-hidden rounded-[20px] bg-[#2A332E] [container-type:size] md:mx-4 md:aspect-video md:max-h-[60vh] md:flex-none">
        <video ref={video} autoPlay playsInline muted className="size-full object-cover" aria-hidden="true" />
        {/* The frozen photo, scaled like the video's object-cover so outlines land on the numbers. */}
        <div
          aria-hidden="true"
          className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 ${frame ? "" : "hidden"}`}
          style={frame ? { aspectRatio: `${frame.w} / ${frame.h}`, width: `max(100cqw, calc(100cqh * ${frame.w / frame.h}))` } : undefined}
        >
          <canvas ref={view} className="size-full" />
          <div className={`absolute inset-0 ${status === "review" ? "bg-[#101814]/45" : ""}`} />
          {status === "reading" && <div className="absolute inset-x-0 h-[15%] bg-gradient-to-b from-transparent via-[#5DCAA5]/40 to-transparent motion-safe:animate-scan-sweep" />}
          {frame &&
            lines.map((l, i) => (
              <span
                key={i}
                onClick={() => setChosen(l.din)}
                className={`absolute cursor-pointer rounded-md ${
                  l.din === chosen ? "bg-[#5DCAA5]/15 outline-3 outline-[#5DCAA5]" : "outline-2 outline-white/80 outline-dashed"
                }`}
                style={{
                  left: `${((l.bbox.x0 - 6) / frame.w) * 100}%`,
                  top: `${((l.bbox.y0 - 6) / frame.h) * 100}%`,
                  width: `${((l.bbox.x1 - l.bbox.x0 + 12) / frame.w) * 100}%`,
                  height: `${((l.bbox.y1 - l.bbox.y0 + 12) / frame.h) * 100}%`,
                }}
              />
            ))}
        </div>
        <p role="status" className="absolute top-3 left-1/2 w-max max-w-[92%] -translate-x-1/2 rounded-2xl bg-[#101814]/85 px-3.5 py-2 text-center text-sm font-bold text-[#9FE1CB]">
          {message}
        </p>
      </div>

      <div className="flex flex-col items-center gap-2 px-5 pt-4">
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
              <button type="button" onClick={() => use(chosen)} className={`min-h-12 w-full max-w-sm rounded-control bg-[#5DCAA5] px-5 text-lg font-bold text-[#08221A] ${focusRing}`}>
                Use DIN {chosen}
              </button>
            )}
            <button type="button" onClick={retake} className={textLink}>
              Retake
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={capture}
            disabled={status !== "ready"}
            aria-label="Take photo"
            className={`flex size-19 items-center justify-center rounded-full border-4 border-white disabled:opacity-40 ${focusRing}`}
          >
            <span className="size-15 rounded-full bg-white" />
          </button>
        )}
        <div className="flex flex-wrap justify-center gap-x-5">
          <button type="button" onClick={() => fileInput.current?.click()} disabled={status === "reading"} className={`${textLink} gap-1.5 disabled:opacity-40`}>
            <Camera className="size-5" aria-hidden="true" /> Use the camera app
          </button>
          <Link href="/medications?add=1" className={textLink}>
            Type the DIN instead
          </Link>
        </div>
        <input ref={fileInput} type="file" accept="image/*" capture="environment" onChange={fromCameraApp} className="hidden" tabIndex={-1} aria-hidden="true" />
        {status !== "review" && <WhereIsTheDin />}
        <p className="pb-2 text-center text-sm text-[#B8C7C0]">Photos are read on this phone and deleted right away. They&rsquo;re never uploaded.</p>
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
        <p className="text-[#DCE8E3]">Look for &ldquo;DIN&rdquo; and 8 digits. On a box it&rsquo;s small print, often near the bottom or by the count; on a pharmacy label, near the drug name.</p>
      </div>
    </details>
  );
}
