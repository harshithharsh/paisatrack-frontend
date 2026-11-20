/**
 * Small sounds made in the browser (Web Audio), so there are no sound files to load.
 * Every call is silent where audio isn't available, and never throws.
 */
let ctx: AudioContext | null = null;

const audio = () => {
  const Ctor = typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  if (!Ctor) return null;
  ctx ??= new Ctor();
  return ctx;
};

/** Wakes the audio engine. Call it from the click itself, so the browser allows the sound that follows. */
export function primeSound() {
  try {
    void audio()?.resume();
  } catch {
    // no sound
  }
}

/** A small, soft chime for a goal reached and closed: three quick rising bell notes (C6, E6, G6), under half a second. */
export function playGoalChime() {
  try {
    const a = audio();
    if (!a) return;
    void a.resume();
    const start = a.currentTime + 0.02;
    [1046.5, 1318.5, 1568].forEach((freq, i) => {
      const t = start + i * 0.09;
      const last = i === 2;
      const tone = a.createOscillator();
      const gain = a.createGain();
      tone.type = 'sine';
      tone.frequency.setValueAtTime(freq, t);
      // Quick, gentle attack and a soft ring-out; the last note rings a little longer.
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.1, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + (last ? 0.45 : 0.22));
      tone.connect(gain).connect(a.destination);
      tone.start(t);
      tone.stop(t + (last ? 0.5 : 0.25));
    });
  } catch {
    // no sound
  }
}
