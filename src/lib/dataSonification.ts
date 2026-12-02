export interface SonificationController {
  stop: () => void;
}

export function isSonificationSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { AudioContext?: unknown; webkitAudioContext?: unknown };
  return Boolean(w.AudioContext || w.webkitAudioContext);
}

export function sonifyNumericSeries(
  values: number[],
  options?: {
    minFreqHz?: number;
    maxFreqHz?: number;
    stepMs?: number;
    onStep?: (index: number) => void;
    onEnd?: () => void;
  }
): SonificationController | null {
  if (typeof window === "undefined" || values.length === 0) return null;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctor = w.AudioContext || w.webkitAudioContext;
  if (!Ctor) return null;

  const minFreq = options?.minFreqHz ?? 240;
  const maxFreq = options?.maxFreqHz ?? 760;
  const stepMs = options?.stepMs ?? 170;
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal || 1;

  let ctx: AudioContext | null = null;
  try {
    ctx = new Ctor();
  } catch {
    return null;
  }

  let stopped = false;
  let timer: number | undefined;
  let index = 0;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (timer !== undefined) window.clearTimeout(timer);
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
    options?.onEnd?.();
  };

  const playNext = () => {
    if (stopped || !ctx || index >= values.length) {
      stop();
      return;
    }
    const val = values[index];
    const ratio = (val - minVal) / span;
    const freq = minFreq + ratio * (maxFreq - minFreq);
    options?.onStep?.(index);

    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + stepMs / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + stepMs / 1000);
    } catch {
      stop();
      return;
    }

    index += 1;
    timer = window.setTimeout(playNext, stepMs);
  };

  playNext();
  return { stop };
}

export function isSpeechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

export function speakEditorialText(text: string, lang = "pt-BR", onEnd?: () => void): boolean {
  if (!isSpeechSupported()) return false;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 1.0;
    if (onEnd) utterance.onend = onEnd;
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function stopEditorialSpeech(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}
