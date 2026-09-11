import { auth } from "@/auth";
import { redirect, notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import EditClassRosterForm from "@/components/EditClassRosterForm";

export default async function EditClassRosterPage({ params }: { params: Promise<{ classId: string }> }) {
  const session = await auth();
  if (!session?.user || !["admin", "teacher", "power_user"].includes(session.user.role ?? "")) {
    redirect("/dashboard");
  }

  const { classId } = await params;
  const schoolId = session.user.schoolId!;
  const id = Number(classId);

  const [cls, allStudents] = await Promise.all([
    prisma.class.findFirst({
      where: { id, schoolId },
      include: {
        teacher: { select: { firstName: true, lastName: true, googleEmail: true } },
        students: { include: { student: { select: { id: true, firstName: true, lastName: true, grade: true, homeroom: true } } } },
      },
    }),
    prisma.student.findMany({
      where: { schoolId },
      select: { id: true, firstName: true, lastName: true, grade: true, homeroom: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
  ]);

  if (!cls) notFound();

  const isAdmin = session.user.role === "admin";
  const isOwner = session.user.staffId != null && session.user.staffId === cls.teacherId;
  if (!isAdmin && !isOwner) redirect("/dashboard");

  const roster = cls.students
    .map((sc) => sc.student)
    .sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName));

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <Link href="/dashboard" className="text-sm text-gray-400 hover:text-blue-600">← Dashboard</Link>
      <div>
        <h1 className="text-2xl font-bold">{cls.period ? `${cls.name} (Period ${cls.period})` : cls.name}</h1>
        <p className="text-sm text-gray-500">
          Imported class — teacher {cls.teacher.firstName} {cls.teacher.lastName}. Only the student roster can be
          edited here; the class name and period come from PowerSchool. If this class is co-taught, each
          teacher&apos;s roster is separate — changes here don&apos;t affect a co-teacher&apos;s copy.
        </p>
      </div>
      <EditClassRosterForm classId={cls.id} initialStudents={roster} allStudents={allStudents} />
    </div>
  );
}
