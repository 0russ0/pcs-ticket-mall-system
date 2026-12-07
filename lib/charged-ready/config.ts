import { prisma } from "@/lib/prisma";

/*
 * Charged & Ready is an add-on. Two locks must both be open before anything
 * of it appears or runs:
 *
 *  1. CHARGED_READY_ENABLED=true  (Vercel environment variable)
 *     Deployment-wide kill switch. Unset/false = the add-on does not exist
 *     on that deployment: no menu link, pages redirect, APIs 404, cron no-ops.
 *
 *  2. cr_school_configs row with enabled = true   (per school)
 *     The add-on is switched on for that school (what gets toggled when the
 *     add-on is sold). Schools without a row never see it.
 *
 * Inside an enabled school, its admins then control the collector and points
 * switches stored on the same row.
 */

export function addonDeployed(): boolean {
  return process.env.CHARGED_READY_ENABLED === "true";
}

export type CrSchoolConfig = NonNullable<Awaited<ReturnType<typeof prisma.crSchoolConfig.findUnique>>>;

/** The school's config if the add-on is deployed and enabled for it; otherwise null. Never throws. */
export async function getEnabledConfig(schoolId: number | undefined | null): Promise<CrSchoolConfig | null> {
  if (!addonDeployed() || !schoolId) return null;
  try {
    const cfg = await prisma.crSchoolConfig.findUnique({ where: { schoolId } });
    return cfg?.enabled ? cfg : null;
  } catch {
    return null; // tables not created yet, or DB hiccup: behave as "off"
  }
}

/** Every school that has the add-on on and its collector switched on. */
export async function schoolsToCollect(): Promise<CrSchoolConfig[]> {
  if (!addonDeployed()) return [];
  return prisma.crSchoolConfig.findMany({ where: { enabled: true, collectorEnabled: true } });
}

/** True when the error means the cr_ tables haven't been created yet. */
export function isMissingTable(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  return e?.code === "P2021" || /does not exist/i.test(e?.message ?? "");
}

type SessionUser = { role?: string; staffId?: number; schoolId?: number } | undefined | null;

/**
 * Can this user see Charged & Ready? Requires the add-on to be deployed and
 * enabled for the user's school; then admins always, teachers/power users only
 * with a C&R grant. Never throws, so shared UI (the nav bar) can't break.
 */
export async function hasCrAccess(user: SessionUser): Promise<boolean> {
  if (!user || !addonDeployed()) return false;
  if (user.role !== "admin" && user.role !== "teacher" && user.role !== "power_user") return false;
  const cfg = await getEnabledConfig(user.schoolId);
  if (!cfg) return false;
  if (user.role === "admin") return true;
  if (!user.staffId) return false;
  try {
    const grant = await prisma.crStaffGrant.findUnique({ where: { staffId: user.staffId } });
    return !!grant && grant.schoolId === user.schoolId;
  } catch {
    return false;
  }
}

/** Admin of a school that has the add-on. Returns the school's config, or null. */
export async function crAdminConfig(user: SessionUser): Promise<CrSchoolConfig | null> {
  if (user?.role !== "admin") return null;
  return getEnabledConfig(user.schoolId);
}
