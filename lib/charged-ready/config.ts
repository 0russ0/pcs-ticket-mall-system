import { prisma } from "@/lib/prisma";
import { getSetting, setSetting } from "@/lib/settings";

/** The real school. Charged & Ready never touches demo school 2. */
export const CR_SCHOOL_ID = Number(process.env.CR_SCHOOL_ID || 1);

/** Google OU holding student Chromebooks (sub-OUs included). */
export const CR_STUDENT_OU_PATH = process.env.CR_STUDENT_OU_PATH || "/Central/Students";

/** Admin settings (stored in the existing admin_settings key/value table). */
export const CR_SETTINGS = {
  collectorEnabled: { key: "cr_collector_enabled", default: "false" },
  pointsEnabled: { key: "cr_points_enabled", default: "false" },
  pointsPreview: { key: "cr_points_preview", default: "true" },
} as const;

export type CrSettingName = keyof typeof CR_SETTINGS;

export async function getCrSetting(name: CrSettingName, schoolId = CR_SCHOOL_ID): Promise<string> {
  const v = await getSetting(schoolId, CR_SETTINGS[name].key);
  return v === "" ? CR_SETTINGS[name].default : v;
}

export async function getCrFlags(schoolId = CR_SCHOOL_ID) {
  const [collectorEnabled, pointsEnabled, pointsPreview] = await Promise.all([
    getCrSetting("collectorEnabled", schoolId),
    getCrSetting("pointsEnabled", schoolId),
    getCrSetting("pointsPreview", schoolId),
  ]);
  return {
    collectorEnabled: collectorEnabled === "true",
    pointsEnabled: pointsEnabled === "true",
    pointsPreview: pointsPreview !== "false",
  };
}

export async function setCrFlag(name: CrSettingName, value: boolean, schoolId = CR_SCHOOL_ID) {
  return setSetting(schoolId, CR_SETTINGS[name].key, value ? "true" : "false");
}

/** True when the error means the cr_ tables haven't been created yet (before `prisma db push`). */
export function isMissingTable(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  return e?.code === "P2021" || /does not exist/i.test(e?.message ?? "");
}

type SessionUser = { role?: string; staffId?: number; schoolId?: number } | undefined | null;

/**
 * Admins always; teachers/power users only with a C&R grant. Never throws —
 * returns false if the tables don't exist yet, so shared UI (the nav bar)
 * can't break because of this module.
 */
export async function hasCrAccess(user: SessionUser): Promise<boolean> {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (!user.staffId || (user.role !== "teacher" && user.role !== "power_user")) return false;
  try {
    const grant = await prisma.crStaffGrant.findUnique({ where: { staffId: user.staffId } });
    return !!grant && grant.schoolId === user.schoolId;
  } catch {
    return false;
  }
}
