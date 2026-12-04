import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { reportDateRange } from "@/lib/reportDateRange";

const MAX_ROWS = 5000;

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user || session.user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const schoolId = session.user.schoolId!;
  const range = reportDateRange(req);

  const where = { schoolId, ...(range ? { createdAt: range } : {}) };
  const records = await prisma.pointAward.findMany({
    where,
    include: {
      student: { select: { firstName: true, lastName: true, grade: true, homeroom: true, team: true } },
      staff: { select: { firstName: true, lastName: true, googleEmail: true } },
      category: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: MAX_ROWS,
  });
  const total = records.length < MAX_ROWS ? records.length : await prisma.pointAward.count({ where });

  return NextResponse.json(records.map((r) => ({
    id: r.id,
    // Eastern calendar day, so evening awards don't show as the next day.
    date: r.createdAt.toLocaleDateString("en-CA", { timeZone: "America/New_York" }),
    studentName: `${r.student.firstName} ${r.student.lastName}`,
    grade: r.student.grade,
    homeroom: r.student.homeroom,
    team: r.student.team,
    points: r.points,
    category: r.category.name,
    reason: r.reason ?? "",
    awardedBy: `${r.staff.firstName ?? ""} ${r.staff.lastName ?? ""}`.trim() || r.staff.googleEmail,
  })), { headers: { "X-Total-Count": String(total) } });
}
