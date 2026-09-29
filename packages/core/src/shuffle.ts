/**
 * Deterministic Fisher–Yates shuffle.
 *
 * Exercise views shuffle their options once per exercise; seeding with a
 * value derived from the exercise keeps the order stable across re-renders
 * and retries, so buttons never jump under the learner's finger. The LCG is
 * deliberately tiny — this is for layout stability, not randomness quality.
 */
export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  let s = Math.abs(Math.floor(seed)) % 233280;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** A small stable integer from a string, for seeding `seededShuffle`. */
export function stringSeed(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}
