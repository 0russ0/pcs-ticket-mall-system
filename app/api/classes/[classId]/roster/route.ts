import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

// Roster editing for an imported (PowerSchool) class. Unlike custom
// ClassGroup classes, an imported co-taught course has one independent Class
// row per teacher (no shared group to sync) — so this only ever touches the
// single Class row identified by classId.
export async function PATCH(req: Request, { params }: { params: Promise<{ classId: string }> }) {
  const session = await auth();
  if (!session?.user || !["admin", "teacher", "power_user"].includes(session.user.role ?? "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { classId } = await params;
  const schoolId = session.user.schoolId!;
  const id = Number(classId);

  const cls = await prisma.class.findFirst({ where: { id, schoolId } });
  if (!cls) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isAdmin = session.user.role === "admin";
  const isOwner = session.user.staffId != null && session.user.staffId === cls.teacherId;
  if (!isAdmin && !isOwner) {
    return NextResponse.json({ error: "You don't have access to manage this class" }, { status: 403 });
  }

  const body = await req.json();

  if (Array.isArray(body.addStudentIds) && body.addStudentIds.length > 0) {
    const addIds: number[] = body.addStudentIds.map(Number);
    const validStudents = await prisma.student.findMany({ where: { id: { in: addIds }, schoolId }, select: { id: true } });
    const validIds = validStudents.map((s) => s.id);
    const existing = await prisma.studentClass.findMany({ where: { classId: id, studentId: { in: validIds } }, select: { studentId: true } });
    const existingIds = new Set(existing.map((e) => e.studentId));
    const toAdd = validIds.filter((sid) => !existingIds.has(sid));
    if (toAdd.length > 0) {
      await prisma.studentClass.createMany({ data: toAdd.map((studentId) => ({ studentId, classId: id })) });
    }
  }

  if (Array.isArray(body.removeStudentIds) && body.removeStudentIds.length > 0) {
    const removeIds: number[] = body.removeStudentIds.map(Number);
    await prisma.studentClass.deleteMany({ where: { classId: id, studentId: { in: removeIds } } });
  }

  const roster = await prisma.studentClass.findMany({
    where: { classId: id },
    include: { student: { select: { id: true, firstName: true, lastName: true, grade: true, homeroom: true } } },
    orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
  });

  return NextResponse.json({ students: roster.map((r) => r.student) });
}
