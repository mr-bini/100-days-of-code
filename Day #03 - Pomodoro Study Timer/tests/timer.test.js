"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../timer-core.js");

test("formatTime handles minutes and hours", () => {
  assert.equal(C.formatTime(0), "00:00");
  assert.equal(C.formatTime(65), "01:05");
  assert.equal(C.formatTime(1500), "25:00");
  assert.equal(C.formatTime(3661), "01:01:01");
  assert.equal(C.formatTime(-5), "00:00");
});

test("parseMinutes clamps to allowed range", () => {
  assert.equal(C.parseMinutes("25", 25, 1, 180), 25);
  assert.equal(C.parseMinutes("0", 25, 1, 180), 1);
  assert.equal(C.parseMinutes("999", 25, 1, 180), 180);
  assert.equal(C.parseMinutes("abc", 25, 1, 180), 25);
});

test("progressPercent is bounded 0..100", () => {
  assert.equal(C.progressPercent(1500, 1500), 0);
  assert.equal(C.progressPercent(750, 1500), 50);
  assert.equal(C.progressPercent(0, 1500), 100);
  assert.equal(C.progressPercent(0, 0), 0);
});

test("long break after every 4th focus session", () => {
  assert.equal(C.nextMode("focus", 1, 4), "short");
  assert.equal(C.nextMode("focus", 3, 4), "short");
  assert.equal(C.nextMode("focus", 4, 4), "long");
  assert.equal(C.nextMode("focus", 8, 4), "long");
  assert.equal(C.nextMode("short", 4, 4), "focus");
});

test("computeStats counts today and computes study streak", () => {
  const sessions = [
    { mode: "focus", minutes: 25, completedAt: "2026-12-30T10:00:00Z" },
    { mode: "focus", minutes: 25, completedAt: "2026-12-31T10:00:00Z" },
    { mode: "focus", minutes: 25, completedAt: "2026-12-31T11:00:00Z" },
    { mode: "short", minutes: 5, completedAt: "2026-12-31T11:05:00Z" },
  ];
  const stats = C.computeStats(sessions, "2026-12-31");
  assert.equal(stats.total, 3);
  assert.equal(stats.totalMinutes, 75);
  assert.equal(stats.todayCount, 2);
  assert.equal(stats.todayMinutes, 50);
  assert.equal(stats.streak, 2);
});

test("computeStats streak is zero when no recent sessions", () => {
  const stats = C.computeStats(
    [{ mode: "focus", minutes: 25, completedAt: "2026-01-01T10:00:00Z" }],
    "2026-12-31"
  );
  assert.equal(stats.streak, 0);
});
