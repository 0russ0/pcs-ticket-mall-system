import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { refreshLeaderboard } from "@/lib/leaderboard";

// For a teacher's own in-classroom "shop" — a redemption that never goes
// through the official Store/Order flow. Only admins and teachers explicitly
// granted a PointDeductionPermission can use this, and only against their
// own students (enrolled in one of that teacher's classes). Only decrements
// totalPoints (spendable balance) — lifetimePoints, what leaderboards rank
// on, is never touched, same as a real order.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user || !["admin", "teacher", "power_user"].includes(session.user.role ?? "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const schoolId = session.user.schoolId!;
  const staffId = session.user.staffId!;
  const isAdmin = session.user.role === "admin";

  if (!isAdmin) {
    const grant = await prisma.pointDeductionPermission.findUnique({ where: { staffId } });
    if (!grant) {
      return NextResponse.json({ error: "You don't have permission to deduct points. Ask an admin to add you on the Settings page." }, { status: 403 });
    }
  }

  const body = await req.json();
  const studentId = Number(body.student_id);
  const points = Number(body.points);
  const reason: string | null = body.reason?.trim() || null;

  if (!studentId || !Number.isInteger(points) || points < 1) {
    return NextResponse.json({ error: "Missing student or invalid point amount" }, { status: 400 });
  }

  const student = await prisma.student.findFirst({ where: { id: studentId, schoolId } });
  if (!student) return NextResponse.json({ error: "Student not found" }, { status: 404 });

  if (!isAdmin) {
    const isOwnStudent = await prisma.studentClass.findFirst({ where: { studentId, class: { teacherId: staffId } } });
    if (!isOwnStudent) {
      return NextResponse.json({ error: "You can only deduct points from your own students." }, { status: 403 });
    }
  }

  if (student.totalPoints < points) {
    return NextResponse.json({ error: `${student.firstName} only has ${student.totalPoints} points.` }, { status: 400 });
  }

  await prisma.$transaction([
    prisma.pointDeduction.create({
      data: { schoolId, studentId, staffId, points, reason },
    }),
    prisma.student.update({
      where: { id: studentId },
      data: { totalPoints: { decrement: points } },
    }),
  ]);

  await refreshLeaderboard(schoolId);

  const updated = await prisma.student.findUnique({ where: { id: studentId } });

  return NextResponse.json({
    success: true,
    message: `-${points} points deducted from ${student.firstName} ${student.lastName}`,
    totalPoints: updated?.totalPoints,
  });
}
