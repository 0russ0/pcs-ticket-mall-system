// Charged & Ready — collector. Pulls read-only battery telemetry for student
// Chromebooks from Google and stores it. Idempotent: running it twice stores
// nothing new the second time. Writes only to cr_ tables.
import { prisma } from "@/lib/prisma";
import { CR_SCHOOL_ID, CR_STUDENT_OU_PATH, getCrFlags } from "./config";
import { getAccessToken, googleConfigured, listBatteryTelemetry, listStudentDevices } from "./google";
import { nextAssignment, normalizeSamples, proposePairing, readHealth, schoolDateOf, telemetryWindowStart, toDbDate } from "./core";

export type CollectorResult = {
  status: "ok" | "partial" | "failed" | "skipped";
  reason?: string;
  runId?: number;
  devicesSeen?: number;
  devicesReporting?: number;
  samplesNew?: number;
  pairingsChanged?: number;
  errors?: string[];
};

const BATCH = 50;

async function inBatches<T>(items: T[], fn: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += BATCH) await fn(items.slice(i, i + BATCH));
}

export async function runCollector(opts: { trigger: "github" | "vercel" | "manual"; force?: boolean }): Promise<CollectorResult> {
  const schoolId = CR_SCHOOL_ID;
  if (!googleConfigured()) return { status: "skipped", reason: "Google credentials are not configured" };
  const flags = await getCrFlags(schoolId);
  if (!flags.collectorEnabled && !opts.force) return { status: "skipped", reason: "Collector is turned off in Charged & Ready settings" };

  const errors: string[] = [];
  const run = await prisma.crCollectorRun.create({ data: { schoolId, trigger: opts.trigger, status: "running" } });
  let devicesSeen = 0;
  let devicesReporting = 0;
  let samplesNew = 0;
  let pairingsChanged = 0;

  try {
    const lastGood = await prisma.crCollectorRun.findFirst({
      where: { schoolId, status: { in: ["ok", "partial"] } },
      orderBy: { startedAt: "desc" },
    });
    const since = telemetryWindowStart(lastGood?.startedAt ?? null);

    const token = await getAccessToken();
    const directory = (await listStudentDevices(token, CR_STUDENT_OU_PATH)).filter(
      (d) => d.deviceId && d.serialNumber && d.status !== "DEPROVISIONED"
    );
    devicesSeen = directory.length;

    let telemetry: Awaited<ReturnType<typeof listBatteryTelemetry>> = [];
    try {
      telemetry = await listBatteryTelemetry(token, since);
    } catch (e) {
      errors.push(`telemetry: ${(e as Error).message}`);
    }
    const telemetryById = new Map(telemetry.map((t) => [t.deviceId, t]));

    // 1) Devices (metadata + latest battery state)
    const deviceRows = directory.map((d) => {
      const t = telemetryById.get(d.deviceId);
      const samples = normalizeSamples(t?.batteryStatusReport);
      const health = readHealth(t?.batteryStatusReport, t?.batteryInfo);
      const last = samples[samples.length - 1];
      return { d, samples, health, last };
    });

    await inBatches(deviceRows, (chunk) =>
      prisma.$transaction(
        chunk.map(({ d, health, last }) => {
          const meta = {
            schoolId,
            serialNumber: d.serialNumber!.slice(0, 64),
            assetId: d.annotatedAssetId?.slice(0, 100) ?? null,
            model: d.model?.slice(0, 200) ?? null,
            orgUnitPath: d.orgUnitPath?.slice(0, 300) ?? null,
            deviceStatus: d.status?.slice(0, 40) ?? null,
            lastSyncAt: d.lastSync ? new Date(d.lastSync) : null,
          };
          const battery = last
            ? {
                designCapacity: health.designCapacity,
                lastSampleAt: last.reportTime,
                lastChargePct: last.chargePct,
                lastHealthPct: health.healthPct,
                lastGoogleHealth: health.googleHealth,
                lastCycleCount: health.cycleCount,
              }
            : {};
          return prisma.crDevice.upsert({
            where: { id: d.deviceId },
            create: { id: d.deviceId, ...meta, ...battery },
            update: { ...meta, ...battery },
          });
        })
      )
    );

    // 2) Samples (deduped by the unique (device, reportTime) index)
    const sampleRows = deviceRows.flatMap(({ d, samples }) =>
      samples.map((s) => ({
        deviceId: d.deviceId,
        reportTime: s.reportTime,
        schoolDate: toDbDate(s.schoolDate),
        chargePct: s.chargePct,
        status: s.status,
        dischargeRate: s.dischargeRate,
        remainingCapacity: s.remainingCapacity,
        voltage: s.voltage,
        current: s.current,
        temperature: s.temperature,
      }))
    );
    devicesReporting = deviceRows.filter((r) => r.samples.length > 0).length;
    for (let i = 0; i < sampleRows.length; i += 1000) {
      const res = await prisma.crSample.createMany({ data: sampleRows.slice(i, i + 1000), skipDuplicates: true });
      samplesNew += res.count;
    }

    // 3) One health snapshot per device per day
    const today = toDbDate(schoolDateOf(new Date()));
    const healthRows = deviceRows.filter((r) => r.health.healthPct !== null || r.health.cycleCount !== null);
    await inBatches(healthRows, (chunk) =>
      prisma.$transaction(
        chunk.map(({ d, health }) =>
          prisma.crHealthSnapshot.upsert({
            where: { deviceId_snapshotDate: { deviceId: d.deviceId, snapshotDate: today } },
            create: { deviceId: d.deviceId, snapshotDate: today, ...health },
            update: { ...health },
          })
        )
      )
    );

    // 4) Device -> student pairing (most recent signed-in student; manual pairings win)
    try {
      const students = await prisma.student.findMany({
        where: { schoolId, googleEmail: { not: null } },
        select: { id: true, googleEmail: true },
      });
      const studentIdByEmail = new Map(students.map((s) => [s.googleEmail!.toLowerCase(), s.id]));
      const existing = new Map(
        (await prisma.crAssignment.findMany({ where: { schoolId } })).map((a) => [a.deviceId, a])
      );
      const changes = directory
        .map((d) => ({ d, next: nextAssignment(existing.get(d.deviceId) ?? null, proposePairing(d.recentUsers, d.annotatedUser, studentIdByEmail)) }))
        .filter((c): c is { d: typeof c.d; next: NonNullable<typeof c.next> } => c.next !== null);
      await inBatches(changes, (chunk) =>
        prisma.$transaction(
          chunk.flatMap(({ d, next }) => [
            prisma.crAssignment.upsert({
              where: { deviceId: d.deviceId },
              create: { deviceId: d.deviceId, schoolId, ...next },
              update: { ...next, setByStaffId: null },
            }),
            prisma.crAssignmentLog.create({
              data: { deviceId: d.deviceId, studentId: next.studentId, source: next.source, confidence: next.confidence },
            }),
          ])
        )
      );
      pairingsChanged = changes.length;
    } catch (e) {
      errors.push(`pairing: ${(e as Error).message}`);
    }

    const status = errors.length ? "partial" : "ok";
    await prisma.crCollectorRun.update({
      where: { id: run.id },
      data: { status, finishedAt: new Date(), devicesSeen, devicesReporting, samplesNew, pairingsChanged, errors: errors.length ? errors : undefined },
    });
    return { status, runId: run.id, devicesSeen, devicesReporting, samplesNew, pairingsChanged, errors };
  } catch (e) {
    errors.push((e as Error).message);
    await prisma.crCollectorRun
      .update({
        where: { id: run.id },
        data: { status: "failed", finishedAt: new Date(), devicesSeen, devicesReporting, samplesNew, pairingsChanged, errors },
      })
      .catch(() => undefined);
    return { status: "failed", runId: run.id, errors };
  }
}
