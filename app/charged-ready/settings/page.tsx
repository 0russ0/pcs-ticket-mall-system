import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { crAdminConfig } from "@/lib/charged-ready/config";
import { googleKeyConfigured } from "@/lib/charged-ready/google";
import CrSettingsClient from "./CrSettingsClient";
import CrAdminsForm from "./CrAdminsForm";

export const dynamic = "force-dynamic";

export default async function ChargedReadySettings() {
  const session = await auth();
  const cfg = await crAdminConfig(session?.user);
  if (!cfg) notFound();

  const grants = await prisma.crStaffGrant.findMany({ where: { schoolId: cfg.schoolId }, orderBy: { createdAt: "asc" } });
  const staff = grants.length
    ? await prisma.staff.findMany({
        where: { schoolId: cfg.schoolId, id: { in: grants.map((g) => g.staffId) } },
        select: { id: true, firstName: true, lastName: true, googleEmail: true },
      })
    : [];
  const staffById = new Map(staff.map((s) => [s.id, s]));
  const googleReady = googleKeyConfigured() && !!(cfg.googleCustomerId || process.env.GOOGLE_CR_CUSTOMER) && cfg.studentOuPaths.length > 0;

  return (
    <div className="max-w-lg space-y-4">
      <CrSettingsClient
        initialFlags={{ collectorEnabled: cfg.collectorEnabled, pointsEnabled: cfg.pointsEnabled, pointsPreview: cfg.pointsPreview }}
        googleReady={googleReady}
        studentOus={cfg.studentOuPaths}
      />
      <CrAdminsForm
        initialGrants={grants.map((g) => {
          const s = staffById.get(g.staffId);
          return {
            id: g.id,
            name: s ? `${s.firstName ?? ""} ${s.lastName ?? ""}`.trim() || s.googleEmail : `Staff #${g.staffId}`,
            email: s?.googleEmail ?? "",
          };
        })}
      />
    </div>
  );
}
