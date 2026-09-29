/**
 * Pure "YYYY-MM-DD" day-key arithmetic. Day keys come from `localDayKey`
 * (already resolved to the user's timezone), so everything here can do plain
 * UTC math and stays DST-safe. Used by stats/calendar views on both clients.
 */

/** [year, month(1-12), day] of a day key. */
export function parseDayKey(dayKey: string): [number, number, number] {
  const [y, m, d] = dayKey.split("-").map(Number);
  return [y!, m!, d!];
}

/** The day key `n` calendar days before `dayKey` (n may be negative). */
export function dayKeyMinus(dayKey: string, n: number): string {
  const [y, m, d] = parseDayKey(dayKey);
  const dt = new Date(Date.UTC(y, m - 1, d) - n * 86_400_000);
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${mm}-${dd}`;
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(dayKey: string): number {
  const [y, m, d] = parseDayKey(dayKey);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** The last `n` day keys ending at `todayKey`, oldest first. */
export function lastNDays(todayKey: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => dayKeyMinus(todayKey, n - 1 - i));
}
