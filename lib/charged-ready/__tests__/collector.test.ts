// Collector run end-to-end against an in-memory database and stubbed Google
// responses (shaped like the real ones seen in the Phase 0 spike).
// Run: npx tsx --test lib/charged-ready/__tests__/*.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

function makeFakeDb() {
  const db = {
    settings: new Map<string, string>([["cr_collector_enabled", "true"]]),
    runs: [] as Row[],
    devices: new Map<string, Row>(),
    samples: new Map<string, Row>(),
    health: new Map<string, Row>(),
    assignments: new Map<string, Row>(),
    log: [] as Row[],
    students: [
      { id: 1, googleEmail: "kid.one@pcs.org", schoolId: 1 },
      { id: 2, googleEmail: "kid.two@pcs.org", schoolId: 1 },
    ],
  };
  const prisma: any = {
    $transaction: (ops: Promise<unknown>[]) => Promise.all(ops),
    adminSetting: {
      findUnique: async ({ where }: any) => {
        const v = db.settings.get(where.schoolId_settingKey.settingKey);
        return v === undefined ? null : { settingValue: v };
      },
    },
    crCollectorRun: {
      create: async ({ data }: any) => {
        const r = { id: db.runs.length + 1, startedAt: new Date(), ...data };
        db.runs.push(r);
        return r;
      },
      findFirst: async () => [...db.runs].reverse().find((r) => r.status === "ok" || r.status === "partial") ?? null,
      update: async ({ where, data }: any) => Object.assign(db.runs.find((r) => r.id === where.id)!, data),
    },
    crDevice: {
      upsert: async ({ where, create, update }: any) => {
        const cur = db.devices.get(where.id);
        const next = cur ? { ...cur, ...update } : { ...create };
        db.devices.set(where.id, next);
        return next;
      },
    },
    crSample: {
      createMany: async ({ data }: any) => {
        let count = 0;
        for (const s of data) {
          const k = `${s.deviceId}|${s.reportTime.toISOString()}`;
          if (!db.samples.has(k)) {
            db.samples.set(k, s);
            count++;
          }
        }
        return { count };
      },
    },
    crHealthSnapshot: {
      upsert: async ({ where, create, update }: any) => {
        const k = `${where.deviceId_snapshotDate.deviceId}|${where.deviceId_snapshotDate.snapshotDate.toISOString()}`;
        db.health.set(k, { ...(db.health.get(k) ?? create), ...update });
      },
    },
    student: {
      findMany: async ({ where }: any) => db.students.filter((s) => s.schoolId === where.schoolId),
    },
    crAssignment: {
      findMany: async () => [...db.assignments.values()],
      upsert: async ({ where, create, update }: any) => {
        const cur = db.assignments.get(where.deviceId);
        db.assignments.set(where.deviceId, cur ? { ...cur, ...update } : { ...create });
      },
    },
    crAssignmentLog: { create: async ({ data }: any) => db.log.push(data) },
  };
  return { db, prisma };
}

const directoryPage = {
  chromeosdevices: [
    {
      deviceId: "dev-a",
      serialNumber: "FVF4YQ3",
      model: "Dell Chromebook 3100",
      orgUnitPath: "/Central/Students/4th Grade",
      status: "ACTIVE",
      lastSync: "2026-10-20T17:48:51.515Z",
      recentUsers: [{ type: "USER_TYPE_MANAGED", email: "kid.one@pcs.org" }, { email: "tech@pcs.org" }],
    },
    {
      deviceId: "dev-b",
      serialNumber: "PF5MGG45",
      model: "Lenovo 500e Chromebook Gen 4s",
      orgUnitPath: "/Central/Students",
      status: "ACTIVE",
      lastSync: "2026-10-20T17:47:13.863Z",
      recentUsers: [{ email: "tech@pcs.org" }],
    },
    { deviceId: "dev-c", serialNumber: "OLD1", status: "DEPROVISIONED", recentUsers: [] },
  ],
};

const telemetryPage = {
  devices: [
    {
      deviceId: "dev-a",
      batteryInfo: [{ designCapacity: "5000" }],
      batteryStatusReport: [
        {
          reportTime: "2026-10-20T17:49:00Z",
          fullChargeCapacity: "2315",
          cycleCount: 118,
          batteryHealth: "BATTERY_REPLACE_NOW",
          sample: [
            { reportTime: "2026-10-20T17:49:00Z", chargeRate: 24, status: "Discharging" },
            { reportTime: "2026-10-20T13:30:00Z", chargeRate: 61, status: "Charging" },
          ],
        },
      ],
    },
    { deviceId: "staff-device", batteryStatusReport: [{ sample: [{ reportTime: "2026-10-20T15:00:00Z", chargeRate: 90 }] }] },
  ],
};

test("collector stores devices, samples, health and pairings, and is idempotent", async () => {
  const { db, prisma } = makeFakeDb();
  (globalThis as any).prisma = prisma; // picked up by lib/prisma.ts instead of a real client

  const { privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  process.env.GOOGLE_CR_SA_KEY = Buffer.from(JSON.stringify({ client_email: "sa@x.iam.gserviceaccount.com", private_key: privateKey })).toString("base64");
  process.env.GOOGLE_CR_CUSTOMER = "C023j18hl";

  const calls: string[] = [];
  (globalThis as any).fetch = async (url: string, init?: any) => {
    calls.push(`${init?.method ?? "GET"} ${url.split("?")[0]}`);
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
    if (url.startsWith("https://oauth2.googleapis.com/token")) return json({ access_token: "tok" });
    if (url.includes("/devices/chromeos")) return json(directoryPage);
    if (url.includes("/telemetry/devices")) return json(telemetryPage);
    return new Response("not found", { status: 404 });
  };

  const { runCollector } = await import("../collector");

  const r1 = await runCollector({ trigger: "manual" });
  assert.equal(r1.status, "ok", JSON.stringify(r1));
  assert.equal(r1.devicesSeen, 2); // deprovisioned device skipped
  assert.equal(r1.devicesReporting, 1);
  assert.equal(r1.samplesNew, 2); // staff device not in student OU -> ignored
  assert.equal(db.devices.get("dev-a")!.lastChargePct, 24);
  assert.equal(db.devices.get("dev-a")!.lastHealthPct, 46.3);
  assert.equal(db.devices.get("dev-b")!.lastChargePct, undefined); // no telemetry: metadata only
  assert.equal(db.assignments.get("dev-a")!.studentId, 1);
  assert.equal(db.assignments.get("dev-a")!.confidence, "medium");
  assert.equal(db.assignments.get("dev-b")!.studentId, null);
  assert.equal(db.health.size, 1);

  // Only reads: every Google call except the token exchange is a GET
  assert.ok(calls.filter((c) => !c.includes("oauth2")).every((c) => c.startsWith("GET ")));

  // Second run: nothing new, no pairing churn
  const r2 = await runCollector({ trigger: "github" });
  assert.equal(r2.samplesNew, 0);
  assert.equal(r2.pairingsChanged, 0);
  assert.equal(db.samples.size, 2);

  // A manual pairing survives later runs
  db.assignments.set("dev-a", { ...db.assignments.get("dev-a")!, studentId: 2, source: "manual" });
  await runCollector({ trigger: "github" });
  assert.equal(db.assignments.get("dev-a")!.studentId, 2);

  // Switched off -> skipped, nothing recorded
  db.settings.set("cr_collector_enabled", "false");
  const runsBefore = db.runs.length;
  const r4 = await runCollector({ trigger: "github" });
  assert.equal(r4.status, "skipped");
  assert.equal(db.runs.length, runsBefore);
});
