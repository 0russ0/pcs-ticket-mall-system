import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import SettingsForm from "./SettingsForm";
import DigestRecipientsForm from "./DigestRecipientsForm";
import PointDeductionPermissionsForm from "./PointDeductionPermissionsForm";
import MasterResetButton from "./MasterResetButton";
import { getSettings } from "@/lib/settings";

export default async function AdminSettingsPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "admin") redirect("/dashboard");

  const schoolId = session.user.schoolId!;
  const [school, settings, categories, recipients, deductionGrants] = await Promise.all([
    prisma.school.findUnique({ where: { id: schoolId } }),
    getSettings(schoolId),
    prisma.pointCategory.findMany({ where: { schoolId }, orderBy: { name: "asc" } }),
    prisma.digestRecipient.findMany({ where: { schoolId }, orderBy: { createdAt: "asc" } }),
    prisma.pointDeductionPermission.findMany({
      where: { schoolId },
      include: { staff: { select: { firstName: true, lastName: true, googleEmail: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  return (
    <div className="max-w-lg mx-auto space-y-4">
      <h1 className="text-2xl font-bold">Settings</h1>
      <p className="text-sm text-gray-500">School: {school?.name}</p>
      <SettingsForm initialSettings={settings} initialCategories={categories} />
      <DigestRecipientsForm initialRecipients={recipients.map((r) => ({ id: r.id, email: r.email }))} />
      <PointDeductionPermissionsForm
        initialGrants={deductionGrants.map((g) => ({
          id: g.id,
          staffId: g.staffId,
          name: `${g.staff.firstName ?? ""} ${g.staff.lastName ?? ""}`.trim() || g.staff.googleEmail,
          email: g.staff.googleEmail,
        }))}
      />
      <MasterResetButton />
    </div>
  );
}
