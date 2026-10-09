import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

// Every house-point addition — the quick +5 button on a teacher's roster,
// power-user bulk awards (student/grade/homeroom targets collapse into a
// per-house HouseBonus row), and house-wheel spins — all land in HouseBonus,
// so this is the single, complete ledger for "who won which competition."
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user || !["admin", "power_user"].includes(session.user.role ?? "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const schoolId = session.user.schoolId!;
  const { searchParams } = new URL(req.url);
  const since = searchParams.get("since");
  const until = searchParams.get("until");

  const rows = await prisma.houseBonus.findMany({
    where: {
      schoolId,
      ...(since || until
        ? { createdAt: { ...(since ? { gte: new Date(since) } : {}), ...(until ? { lte: new Date(until) } : {}) } }
        : {}),
    },
    include: { staff: { select: { firstName: true, lastName: true, googleEmail: true, role: true } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(rows.map((r) => ({
    id: r.id,
    date: r.createdAt.toISOString(),
    house: r.house,
    points: r.points,
    reason: r.reason,
    staffName: `${r.staff.firstName ?? ""} ${r.staff.lastName ?? ""}`.trim() || r.staff.googleEmail,
    staffRole: r.staff.role,
  })));
}
