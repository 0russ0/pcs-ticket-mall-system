// Charged & Ready — pure logic (no database, no network) so it can be unit
// tested and reused if the module is ever split out of Bulldog Bank.

/** Default school timezone; each school can set its own in cr_school_configs. */
export const CR_TIMEZONE = "America/New_York";

/** YYYY-MM-DD for an instant, in the school's timezone (the school's calendar day). */
export function schoolDateOf(instant: string | Date, timeZone: string = CR_TIMEZONE): string {
  const d = typeof instant === "string" ? new Date(instant) : instant;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/**
 * A `@db.Date` value for Prisma. Stored as UTC midnight of the calendar day so
 * it reads back as exactly that day (same convention as GoldenBulldog.observedDate).
 */
export function toDbDate(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

/** Minutes after midnight in the school's timezone. */
export function localMinutes(instant: string | Date, timeZone: string = CR_TIMEZONE): number {
  const d = typeof instant === "string" ? new Date(instant) : instant;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

function num(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export type NormalizedSample = {
  reportTime: Date;
  schoolDate: string;
  chargePct: number | null;
  status: string | null;
  dischargeRate: number | null;
  remainingCapacity: number | null;
  voltage: number | null;
  current: number | null;
  temperature: number | null;
};

/**
 * Flatten Google's batteryStatusReport[].sample[] into clean rows, dropping
 * samples without a time and de-duplicating by reportTime (newest-first order
 * from Google is turned into oldest-first).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeSamples(statusReports: any[] | undefined | null, timeZone: string = CR_TIMEZONE): NormalizedSample[] {
  const seen = new Map<number, NormalizedSample>();
  for (const report of statusReports ?? []) {
    for (const s of report?.sample ?? []) {
      if (!s?.reportTime) continue;
      const t = new Date(s.reportTime);
      if (Number.isNaN(t.getTime()) || seen.has(t.getTime())) continue;
      const pct = num(s.chargeRate);
      seen.set(t.getTime(), {
        reportTime: t,
        schoolDate: schoolDateOf(t, timeZone),
        chargePct: pct === null ? null : Math.max(0, Math.min(100, Math.round(pct))),
        status: typeof s.status === "string" ? s.status.slice(0, 40) : null,
        dischargeRate: num(s.dischargeRate),
        remainingCapacity: num(s.remainingCapacity),
        voltage: num(s.voltage),
        current: num(s.current),
        temperature: num(s.temperature),
      });
    }
  }
  return [...seen.values()].sort((a, b) => a.reportTime.getTime() - b.reportTime.getTime());
}

export type HealthReading = {
  fullChargeCapacity: number | null;
  designCapacity: number | null;
  healthPct: number | null;
  cycleCount: number | null;
  googleHealth: string | null;
};

/** Battery health from the newest status report + static battery info. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function readHealth(statusReports: any[] | undefined | null, batteryInfo: any[] | undefined | null): HealthReading {
  const latest = [...(statusReports ?? [])].sort(
    (a, b) => Date.parse(b?.reportTime ?? 0) - Date.parse(a?.reportTime ?? 0)
  )[0];
  const full = num(latest?.fullChargeCapacity);
  const design = num(batteryInfo?.[0]?.designCapacity);
  return {
    fullChargeCapacity: full,
    designCapacity: design,
    healthPct: full && design ? Math.round((full / design) * 1000) / 10 : null,
    cycleCount: num(latest?.cycleCount),
    googleHealth: typeof latest?.batteryHealth === "string" ? latest.batteryHealth : null,
  };
}

/** Plain-English battery condition used by the replacement list. */
export function batteryCondition(h: { healthPct: number | null; googleHealth: string | null }):
  | "replace_now"
  | "replace_soon"
  | "worn"
  | "ok"
  | "unknown" {
  if (h.googleHealth === "BATTERY_REPLACE_NOW") return "replace_now";
  if (h.googleHealth === "BATTERY_REPLACE_SOON") return "replace_soon";
  if (h.healthPct === null) return "unknown";
  if (h.healthPct < 50) return "replace_now";
  if (h.healthPct < 60) return "replace_soon";
  if (h.healthPct < 70) return "worn";
  return "ok";
}

export type PairingProposal = {
  studentId: number | null;
  userEmail: string | null;
  confidence: "high" | "medium" | "low" | "none";
};

/**
 * Who has this Chromebook? Google lists recent sign-ins newest first (no
 * timestamps). The most recent signed-in *student* wins.
 *  - high:   the only recent user, or also the device's annotated user
 *  - medium: most recent user is a student, but others have used it
 *  - low:    most recent user is not a student, an older user is
 *  - none:   no student has signed in
 */
export function proposePairing(
  recentUsers: { email?: string; type?: string }[] | undefined | null,
  annotatedUser: string | undefined | null,
  studentIdByEmail: Map<string, number>
): PairingProposal {
  const emails = (recentUsers ?? [])
    .map((u) => u.email?.trim().toLowerCase())
    .filter((e): e is string => !!e);
  const firstStudentIdx = emails.findIndex((e) => studentIdByEmail.has(e));
  if (firstStudentIdx === -1) return { studentId: null, userEmail: emails[0] ?? null, confidence: "none" };
  const email = emails[firstStudentIdx];
  const studentId = studentIdByEmail.get(email)!;
  const annotated = annotatedUser?.trim().toLowerCase();
  let confidence: PairingProposal["confidence"];
  if (firstStudentIdx > 0) confidence = "low";
  else if (emails.length === 1 || annotated === email) confidence = "high";
  else confidence = "medium";
  return { studentId, userEmail: email, confidence };
}

/**
 * Should the stored pairing change? Manual pairings set by staff are never
 * overwritten by the collector. Returns null when nothing should change.
 */
export function nextAssignment(
  existing: { studentId: number | null; source: string; confidence: string } | null,
  proposal: PairingProposal
): { studentId: number | null; userEmail: string | null; source: "recent_user"; confidence: PairingProposal["confidence"] } | null {
  if (existing?.source === "manual") return null;
  if (existing && existing.studentId === proposal.studentId && existing.confidence === proposal.confidence) return null;
  // Don't wipe a known student just because nobody has signed in recently.
  if (existing?.studentId && proposal.studentId === null) return null;
  return { studentId: proposal.studentId, userEmail: proposal.userEmail, source: "recent_user", confidence: proposal.confidence };
}

/** How far back to ask Google for reports: overlap the last good run, within bounds. */
export function telemetryWindowStart(lastGoodRunStart: Date | null, now: Date = new Date()): Date {
  const maxBack = 72 * 3600_000;
  const defaultBack = 48 * 3600_000;
  if (!lastGoodRunStart) return new Date(now.getTime() - defaultBack);
  const withOverlap = lastGoodRunStart.getTime() - 6 * 3600_000;
  return new Date(Math.max(withOverlap, now.getTime() - maxBack));
}

/** Normalize configured OU paths: trim, no trailing slash, drop blanks/duplicates. */
export function normalizeOuPaths(paths: string[] | null | undefined): string[] {
  const out = new Set<string>();
  for (const p of paths ?? []) {
    const t = p.trim().replace(/\/+$/, "");
    if (t) out.add(t);
  }
  return [...out];
}

/** Is a device's OU one of the configured OUs or underneath one of them? */
export function inOuScope(orgUnitPath: string | null | undefined, ouPaths: string[]): boolean {
  if (!orgUnitPath) return false;
  return normalizeOuPaths(ouPaths).some((p) => orgUnitPath === p || orgUnitPath.startsWith(`${p}/`));
}
