let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (audioCtx) return audioCtx;

  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;

  try {
    audioCtx = new Ctx();
    return audioCtx;
  } catch {
    return null;
  }
}

export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => undefined);
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  options: { type?: OscillatorType; gain?: number; endFreq?: number } = {},
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();

  osc.type = options.type ?? 'triangle';
  osc.frequency.setValueAtTime(freq, now);
  if (options.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, options.endFreq), now + duration);
  }

  const peak = options.gain ?? 0.16;
  gainNode.gain.setValueAtTime(0.001, now);
  gainNode.gain.exponentialRampToValueAtTime(peak, now + 0.02);
  gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gainNode);
  gainNode.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

export function playTapPop(enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  playTone(ctx, 420, 0, 0.09, { type: 'sine', gain: 0.12, endFreq: 680 });
}

export function playSuccessChime(enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  // Bright C-major marimba arpeggio + sparkle overtone
  playTone(ctx, 523.25, 0, 0.22, { type: 'triangle', gain: 0.2 }); // C5
  playTone(ctx, 659.25, 0.09, 0.24, { type: 'triangle', gain: 0.2 }); // E5
  playTone(ctx, 783.99, 0.18, 0.28, { type: 'triangle', gain: 0.22 }); // G5
  playTone(ctx, 1046.5, 0.27, 0.45, { type: 'sine', gain: 0.22 }); // C6
  playTone(ctx, 1567.98, 0.34, 0.32, { type: 'sine', gain: 0.08 }); // G6 sparkle
}

export function playGentleBoing(enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  // Soft playful woodblock bounce — never harsh
  playTone(ctx, 320, 0, 0.14, { type: 'sine', gain: 0.14, endFreq: 240 });
  playTone(ctx, 260, 0.1, 0.16, { type: 'sine', gain: 0.09, endFreq: 290 });
}

export function playGiftOpen(enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  playTone(ctx, 380, 0, 0.12, { type: 'triangle', gain: 0.16, endFreq: 860 });
  playTone(ctx, 620, 0.08, 0.16, { type: 'sine', gain: 0.14, endFreq: 1240 });
}

export function playMilestoneFanfare(enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  const notes = [
    { f: 523.25, t: 0, d: 0.18 }, // C5
    { f: 659.25, t: 0.12, d: 0.18 }, // E5
    { f: 783.99, t: 0.24, d: 0.18 }, // G5
    { f: 1046.5, t: 0.36, d: 0.24 }, // C6
    { f: 783.99, t: 0.54, d: 0.16 }, // G5
    { f: 1046.5, t: 0.68, d: 0.55 }, // C6
  ];
  for (const n of notes) {
    playTone(ctx, n.f, n.t, n.d, { type: 'triangle', gain: 0.18 });
    playTone(ctx, n.f * 2, n.t + 0.02, n.d * 0.7, { type: 'sine', gain: 0.06 });
  }
}
