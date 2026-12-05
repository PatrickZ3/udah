// Soft two-note success chime, synthesised with the Web Audio API: no audio file to
// load and no dependency. Browser only; silently does nothing if audio is unavailable.

let ctx: AudioContext | null = null;

export function playSuccess(): void {
  try {
    ctx ??= new AudioContext();
    const start = ctx.currentTime + 0.01;
    // A rising major third (E5 → G#5), short and quiet.
    [659.25, 830.61].forEach((freq, i) => {
      const t = start + i * 0.09;
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  } catch {
    // No audio (old browser, blocked autoplay): the toast and check still confirm it.
  }
}
