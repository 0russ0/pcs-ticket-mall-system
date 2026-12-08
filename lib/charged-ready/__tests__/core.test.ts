// Run: npx tsx --test lib/charged-ready/__tests__/*.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  batteryCondition,
  inOuScope,
  normalizeOuPaths,
  localMinutes,
  nextAssignment,
  normalizeSamples,
  proposePairing,
  readHealth,
  schoolDateOf,
  telemetryWindowStart,
  toDbDate,
} from "../core";

test("school day is the Eastern calendar day, across DST", () => {
  assert.equal(schoolDateOf("2026-10-15T11:30:00Z"), "2026-10-15"); // 7:30am EDT
  assert.equal(schoolDateOf("2026-10-16T03:30:00Z"), "2026-10-15"); // 11:30pm EDT previous day
  assert.equal(schoolDateOf("2026-11-02T04:30:00Z"), "2026-11-01"); // 11:30pm EST after DST ends
  assert.equal(schoolDateOf("2026-11-02T05:30:00Z"), "2026-11-02");
  assert.equal(toDbDate("2026-10-15").toISOString(), "2026-10-15T00:00:00.000Z");
  assert.equal(localMinutes("2026-10-15T13:30:00Z"), 9 * 60 + 30);
  assert.equal(localMinutes("2026-12-15T14:30:00Z"), 9 * 60 + 30);
  // another school's timezone
  assert.equal(schoolDateOf("2026-10-16T03:30:00Z", "America/Los_Angeles"), "2026-10-15");
  assert.equal(localMinutes("2026-10-15T16:30:00Z", "America/Chicago"), 11 * 60 + 30);
});

test("samples are flattened, deduped by time and sorted oldest first", () => {
  const reports = [
    {
      reportTime: "2026-10-20T17:00:00Z",
      sample: [
        { reportTime: "2026-10-20T16:00:00Z", chargeRate: 40, status: "Discharging", dischargeRate: 5000 },
        { reportTime: "2026-10-20T15:00:00Z", chargeRate: 55, status: "Charging", dischargeRate: -9000 },
      ],
    },
    {
      reportTime: "2026-10-20T15:30:00Z",
      sample: [
        { reportTime: "2026-10-20T15:00:00Z", chargeRate: 55, status: "Charging" }, // duplicate
        { reportTime: "2026-10-20T13:00:00Z", chargeRate: "101", status: "Full", voltage: "12500" },
        { chargeRate: 50 }, // no time -> dropped
      ],
    },
  ];
  const out = normalizeSamples(reports);
  assert.equal(out.length, 3);
  assert.deepEqual(out.map((s) => s.chargePct), [100, 55, 40]); // 101 clamped to 100
  assert.equal(out[0].voltage, 12500);
  assert.equal(out[1].dischargeRate, -9000);
  assert.equal(out[2].schoolDate, "2026-10-20");
  assert.deepEqual(normalizeSamples(undefined), []);
});

test("battery health from newest report vs design capacity", () => {
  const h = readHealth(
    [
      { reportTime: "2026-10-19T10:00:00Z", fullChargeCapacity: "5000", cycleCount: 10 },
      { reportTime: "2026-10-20T10:00:00Z", fullChargeCapacity: "2315", cycleCount: 118, batteryHealth: "BATTERY_REPLACE_NOW" },
    ],
    [{ designCapacity: "5000" }]
  );
  assert.equal(h.healthPct, 46.3);
  assert.equal(h.cycleCount, 118);
  assert.equal(batteryCondition(h), "replace_now");
  assert.equal(batteryCondition({ healthPct: 55, googleHealth: "BATTERY_HEALTH_NORMAL" }), "replace_soon");
  assert.equal(batteryCondition({ healthPct: 65, googleHealth: null }), "worn");
  assert.equal(batteryCondition({ healthPct: 103.9, googleHealth: "BATTERY_HEALTH_NORMAL" }), "ok");
  assert.equal(batteryCondition({ healthPct: null, googleHealth: null }), "unknown");
  assert.equal(readHealth([], []).healthPct, null);
});

test("pairing picks the most recent signed-in student", () => {
  const students = new Map([
    ["kid1@pcs.org", 101],
    ["kid2@pcs.org", 102],
  ]);
  assert.deepEqual(proposePairing([{ email: "Kid1@pcs.org" }], null, students), { studentId: 101, userEmail: "kid1@pcs.org", confidence: "high" });
  assert.equal(proposePairing([{ email: "kid1@pcs.org" }, { email: "kid2@pcs.org" }], null, students).confidence, "medium");
  assert.equal(proposePairing([{ email: "kid1@pcs.org" }, { email: "x@pcs.org" }], "kid1@pcs.org", students).confidence, "high");
  const tech = proposePairing([{ email: "tech@pcs.org" }, { email: "kid2@pcs.org" }], null, students);
  assert.equal(tech.studentId, 102);
  assert.equal(tech.confidence, "low");
  assert.equal(proposePairing([{ email: "tech@pcs.org" }], null, students).confidence, "none");
  assert.equal(proposePairing(undefined, null, students).studentId, null);
});

test("manual pairings are never overwritten; unchanged pairings are left alone", () => {
  const p = { studentId: 102, userEmail: "kid2@pcs.org", confidence: "medium" as const };
  assert.equal(nextAssignment({ studentId: 101, source: "manual", confidence: "high" }, p), null);
  assert.equal(nextAssignment({ studentId: 102, source: "recent_user", confidence: "medium" }, p), null);
  assert.deepEqual(nextAssignment({ studentId: 101, source: "recent_user", confidence: "high" }, p), { ...p, source: "recent_user" });
  assert.deepEqual(nextAssignment(null, p), { ...p, source: "recent_user" });
  // A known student isn't wiped just because no student signed in recently
  assert.equal(nextAssignment({ studentId: 101, source: "recent_user", confidence: "high" }, { studentId: null, userEmail: null, confidence: "none" }), null);
});

test("telemetry window overlaps the last run and is bounded", () => {
  const now = new Date("2026-10-20T18:00:00Z");
  assert.equal(telemetryWindowStart(null, now).toISOString(), "2026-10-18T18:00:00.000Z");
  assert.equal(telemetryWindowStart(new Date("2026-10-20T17:00:00Z"), now).toISOString(), "2026-10-20T11:00:00.000Z");
  assert.equal(telemetryWindowStart(new Date("2026-10-01T17:00:00Z"), now).toISOString(), "2026-10-17T18:00:00.000Z");
});

test("OU scope: only the configured grade OUs (and below), never the parent", () => {
  const grades = ["2nd", "3rd", "4th", "5th", "6th", "7th", "8th"].map((g) => `/Central/Students/${g} Grade`);
  assert.equal(inOuScope("/Central/Students/4th Grade", grades), true);
  assert.equal(inOuScope("/Central/Students/8th Grade/Loaners", grades), true);
  assert.equal(inOuScope("/Central/Students", grades), false); // devices sitting directly in Students
  assert.equal(inOuScope("/Central/Students/TESTER", grades), false);
  assert.equal(inOuScope("/Central/Staff/Teachers", grades), false);
  assert.equal(inOuScope("/Central/Students/2nd Grade Extra", grades), false); // prefix but not a sub-OU
  assert.equal(inOuScope(null, grades), false);
  assert.deepEqual(normalizeOuPaths([" /Central/Students/2nd Grade/ ", "", "/Central/Students/2nd Grade"]), ["/Central/Students/2nd Grade"]);
});
