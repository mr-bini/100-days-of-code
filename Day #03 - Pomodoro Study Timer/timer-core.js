/* Pure timer helpers — usable in the browser and in Node tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TimerCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function formatTime(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(s / 3600);
    const minutes = Math.floor((s % 3600) / 60);
    const seconds = s % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return hours > 0
      ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
      : `${pad(minutes)}:${pad(seconds)}`;
  }

  function parseMinutes(value, fallback, min, max) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  function progressPercent(remaining, total) {
    if (!total || total <= 0) return 0;
    return Math.min(100, Math.max(0, Math.round(((total - remaining) / total) * 100)));
  }

  function nextMode(mode, completedFocus, longBreakEvery) {
    if (mode !== "focus") return "focus";
    return completedFocus > 0 && completedFocus % longBreakEvery === 0 ? "long" : "short";
  }

  function computeStats(sessions, todayISO) {
    const today = todayISO || new Date().toISOString().slice(0, 10);
    let total = 0;
    let totalMinutes = 0;
    let todayCount = 0;
    let todayMinutes = 0;
    const days = new Set();

    for (const s of sessions) {
      if (!s || s.mode !== "focus") continue;
      total += 1;
      totalMinutes += s.minutes || 0;
      const day = String(s.completedAt || "").slice(0, 10);
      if (day === today) {
        todayCount += 1;
        todayMinutes += s.minutes || 0;
      }
      if (day) days.add(day);
    }

    // Current streak of consecutive days with at least one focus session.
    // Use UTC throughout so the result never depends on the machine timezone.
    const iso = (d) => d.toISOString().slice(0, 10);
    const cursor = new Date(today + "T00:00:00Z");
    if (!days.has(iso(cursor))) cursor.setUTCDate(cursor.getUTCDate() - 1);
    let streak = 0;
    while (days.has(iso(cursor))) {
      streak += 1;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }

    return { total, totalMinutes, todayCount, todayMinutes, streak };
  }

  return { formatTime, parseMinutes, progressPercent, nextMode, computeStats };
});
