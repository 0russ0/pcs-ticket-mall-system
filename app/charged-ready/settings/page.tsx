import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { CR_SCHOOL_ID, getCrFlags, isMissingTable } from "@/lib/charged-ready/config";
import { googleConfigured } from "@/lib/charged-ready/google";
import SetupNotice from "../SetupNotice";
import CrSettingsClient from "./CrSettingsClient";
import CrAdminsForm from "./CrAdminsForm";

export const dynamic = "force-dynamic";

export default async function ChargedReadySettings() {
  const session = await auth();
  if (session?.user?.role !== "admin" || session.user.schoolId !== CR_SCHOOL_ID) redirect("/charged-ready");

  try {
    const [flags, grants] = await Promise.all([
      getCrFlags(),
      prisma.crStaffGrant.findMany({ where: { schoolId: CR_SCHOOL_ID }, orderBy: { createdAt: "asc" } }),
    ]);
    const staff = grants.length
      ? await prisma.staff.findMany({
          where: { id: { in: grants.map((g) => g.staffId) } },
          select: { id: true, firstName: true, lastName: true, googleEmail: true },
        })
      : [];
    const staffById = new Map(staff.map((s) => [s.id, s]));

    return (
      <div className="max-w-lg space-y-4">
        <CrSettingsClient initialFlags={flags} googleReady={googleConfigured()} />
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
  } catch (e) {
    if (isMissingTable(e)) return <SetupNotice />;
    throw e;
  }
}
