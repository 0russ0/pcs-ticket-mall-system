import { prisma } from "@/lib/prisma";
import { batteryCondition, normalizeOuPaths } from "./core";

export type ReplacementRow = {
  deviceId: string;
  serialNumber: string;
  assetId: string | null;
  model: string | null;
  orgUnitPath: string | null;
  healthPct: number | null;
  cycleCount: number | null;
  googleHealth: string | null;
  condition: ReturnType<typeof batteryCondition>;
  student: { id: number; name: string; grade: string; homeroom: string } | null;
  confidence: string | null;
};

/**
 * Devices in scope = this school's devices whose Google OU is one of the
 * school's configured student OUs (or below one). Devices collected earlier
 * from other OUs, or moved out since, are kept in history but not shown.
 */
function deviceScope(schoolId: number, ouPaths: string[]) {
  const ous = normalizeOuPaths(ouPaths);
  return {
    schoolId,
    OR: ous.length
      ? ous.flatMap((p) => [{ orgUnitPath: p }, { orgUnitPath: { startsWith: `${p}/` } }])
      : [{ id: "__none__" }],
  };
}

export async function getOverview(schoolId: number, ouPaths: string[]) {
  const scope = deviceScope(schoolId, ouPaths);
  const since24h = new Date(Date.now() - 24 * 3600_000);
  const [devices, reporting24h, paired, runs] = await Promise.all([
    prisma.crDevice.count({ where: scope }),
    prisma.crDevice.count({ where: { AND: [scope, { lastSampleAt: { gte: since24h } }] } }),
    prisma.crAssignment.count({ where: { schoolId, studentId: { not: null }, device: scope } }),
    prisma.crCollectorRun.findMany({ where: { schoolId }, orderBy: { startedAt: "desc" }, take: 5 }),
  ]);

  const worn = await prisma.crDevice.findMany({
    where: {
      AND: [
        scope,
        {
          OR: [
            { lastGoogleHealth: { in: ["BATTERY_REPLACE_NOW", "BATTERY_REPLACE_SOON"] } },
            { lastHealthPct: { lt: 70 } },
          ],
        },
      ],
    },
    include: { assignment: true },
    orderBy: { lastHealthPct: "asc" },
  });

  const unpaired = await prisma.crDevice.findMany({
    where: { AND: [scope, { OR: [{ assignment: null }, { assignment: { studentId: null } }] }] },
    orderBy: { lastSyncAt: "desc" },
    take: 100,
  });

  const studentIds = [...new Set(worn.map((d) => d.assignment?.studentId).filter((x): x is number => !!x))];
  const students = studentIds.length
    ? await prisma.student.findMany({
        where: { schoolId, id: { in: studentIds } },
        select: { id: true, firstName: true, lastName: true, grade: true, homeroom: true },
      })
    : [];
  const byId = new Map(students.map((s) => [s.id, s]));

  const replacement: ReplacementRow[] = worn
    .map((d) => {
      const s = d.assignment?.studentId ? byId.get(d.assignment.studentId) : undefined;
      return {
        deviceId: d.id,
        serialNumber: d.serialNumber,
        assetId: d.assetId,
        model: d.model,
        orgUnitPath: d.orgUnitPath,
        healthPct: d.lastHealthPct,
        cycleCount: d.lastCycleCount,
        googleHealth: d.lastGoogleHealth,
        condition: batteryCondition({ healthPct: d.lastHealthPct, googleHealth: d.lastGoogleHealth }),
        student: s ? { id: s.id, name: `${s.firstName} ${s.lastName}`, grade: s.grade, homeroom: s.homeroom } : null,
        confidence: d.assignment?.confidence ?? null,
      };
    })
    .filter((r) => r.condition !== "ok" && r.condition !== "unknown");

  const rank = { replace_now: 0, replace_soon: 1, worn: 2, ok: 3, unknown: 4 } as const;
  replacement.sort((a, b) => rank[a.condition] - rank[b.condition] || (a.healthPct ?? 999) - (b.healthPct ?? 999));

  return { devices, reporting24h, paired, runs, replacement, unpaired };
}
