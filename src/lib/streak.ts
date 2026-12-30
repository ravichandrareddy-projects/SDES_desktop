export interface StreakStats {
  current: number;
  best: number;
  activeToday: boolean;
  totalDays: number;
}

function toDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseDayKey(stamp: string): Date | null {
  const [y, m, d] = stamp.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

/** Computes real focus streak stats from backend analytics sessions. */
export function computeFocusStreak(
  sessions: Array<{ dateStamp?: string; status?: string }> | null | undefined,
): StreakStats {
  const activeDays = new Set<string>();
  for (const s of sessions ?? []) {
    const raw = String(s.dateStamp ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) continue;
    const st = String(s.status ?? "").toLowerCase();
    if (st === "deleted" || st === "break" || st === "skipped") continue;
    activeDays.add(raw);
  }

  if (activeDays.size === 0) {
    return { current: 0, best: 0, activeToday: false, totalDays: 0 };
  }

  const today = new Date();
  const todayKey = toDayKey(today);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const yesterdayKey = toDayKey(yesterday);
  const activeToday = activeDays.has(todayKey);

  // Current streak stays alive if user focused today OR yesterday.
  let current = 0;
  if (activeToday || activeDays.has(yesterdayKey)) {
    const cursor = new Date(
      activeToday ? today.getFullYear() : yesterday.getFullYear(),
      activeToday ? today.getMonth() : yesterday.getMonth(),
      activeToday ? today.getDate() : yesterday.getDate(),
    );
    while (activeDays.has(toDayKey(cursor))) {
      current++;
      cursor.setDate(cursor.getDate() - 1);
    }
  }

  // Best historical consecutive-day streak.
  const sorted = Array.from(activeDays).sort();
  let best = 0;
  let run = 0;
  let prevMs: number | null = null;
  for (const key of sorted) {
    const dt = parseDayKey(key);
    if (!dt) continue;
    const ms = dt.getTime();
    if (prevMs !== null && Math.round((ms - prevMs) / 86_400_000) === 1) {
      run++;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prevMs = ms;
  }

  return { current, best, activeToday, totalDays: activeDays.size };
}
