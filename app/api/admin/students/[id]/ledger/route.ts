import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * One student's full account statement.
 *
 * Built because the Approvals page only keeps the last 20 orders, so when a
 * student says "I ordered something and never got it" there was no way to look
 * further back.
 *
 * Admin only. Individual student history is not house-aggregate data — the
 * privacy rule that runs through this app is that nobody sees another
 * student's individual totals outside their own scope.
 *
 * What moves a student's spendable balance, and therefore what has to be here
 * for the running total to reconcile:
 *   + PointAward        (staff awards; negative when a staff member deducts)
 *   + CampaignAward     ONLY where the campaign has addToTotal — house-only
 *                       challenges credit the house, never the student
 *   - Order             deducted at submission; refunded in full on
 *                       cancellation, so a cancelled order nets to zero
 * GoldenBulldog carries no points at all. It is included for context, marked
 * as zero, because "did I get my Golden Bulldog" is the other thing students
 * come to the office about.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user || session.user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const schoolId = session.user.schoolId!;
  const studentId = Number((await params).id);
  if (!Number.isInteger(studentId)) {
    return NextResponse.json({ error: "Bad student id" }, { status: 400 });
  }

  // Scoped by schoolId as well as id — never look up a student by bare id.
  const student = await prisma.student.findFirst({
    where: { id: studentId, schoolId },
    select: {
      id: true,
      externalId: true,
      firstName: true,
      lastName: true,
      grade: true,
      homeroom: true,
      team: true,
      totalPoints: true,
      lifetimePoints: true,
      googleEmail: true,
    },
  });
  if (!student) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  const [orders, awards, campaignAwards, bulldogs] = await Promise.all([
    prisma.order.findMany({
      where: { schoolId, studentId },
      include: {
        items: { include: { product: { select: { name: true } } } },
        approvedStaff: { select: { firstName: true, lastName: true } },
        completedStaff: { select: { firstName: true, lastName: true } },
      },
      orderBy: { submittedAt: "desc" },
    }),
    prisma.pointAward.findMany({
      where: { schoolId, studentId },
      include: {
        category: { select: { name: true } },
        staff: { select: { firstName: true, lastName: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.campaignAward.findMany({
      where: { schoolId, studentId },
      include: {
        campaign: { select: { name: true, addToTotal: true } },
        staff: { select: { firstName: true, lastName: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.goldenBulldog.findMany({
      where: { schoolId, studentId },
      include: {
        category: { select: { name: true } },
        staff: { select: { firstName: true, lastName: true } },
      },
      orderBy: { observedDate: "desc" },
    }),
  ]);

  const staffName = (s: { firstName: string | null; lastName: string | null } | null) =>
    s ? `${s.firstName ?? ""} ${s.lastName ?? ""}`.trim() || null : null;

  type Entry = {
    kind: "order" | "award" | "campaign" | "bulldog";
    id: number;
    at: string;
    points: number;
    affectsBalance: boolean;
    title: string;
    detail: string | null;
    by: string | null;
    status?: string;
    note?: string | null;
  };

  const entries: Entry[] = [];

  for (const o of orders) {
    const items = o.items
      .map((i) => `${i.product.name}${i.quantity > 1 ? ` x${i.quantity}` : ""}`)
      .join(", ");

    // A cancelled order was refunded in full, so it nets to zero on the
    // balance even though it is still worth showing.
    const cancelled = o.status === "cancelled";

    const trail: string[] = [];
    if (o.approvedAt) {
      trail.push(`approved ${o.approvedAt.toISOString().slice(0, 10)}${staffName(o.approvedStaff) ? ` by ${staffName(o.approvedStaff)}` : ""}`);
    }
    if (o.completedAt) {
      trail.push(`picked up ${o.completedAt.toISOString().slice(0, 10)}${staffName(o.completedStaff) ? ` by ${staffName(o.completedStaff)}` : ""}`);
    }
    if (o.cancelledAt) {
      trail.push(
        `cancelled ${o.cancelledAt.toISOString().slice(0, 10)} ${o.cancelledBySelf ? "by the student" : "by staff"} — points refunded`
      );
    }

    entries.push({
      kind: "order",
      id: o.id,
      at: o.submittedAt.toISOString(),
      points: cancelled ? 0 : -o.totalPoints,
      affectsBalance: !cancelled,
      title: items || "Order",
      detail: trail.length ? trail.join(" · ") : "awaiting approval",
      by: null,
      status: o.status,
      note: o.notes,
    });
  }

  for (const a of awards) {
    entries.push({
      kind: "award",
      id: a.id,
      at: a.createdAt.toISOString(),
      points: a.points,
      affectsBalance: true,
      title: a.category.name,
      detail: a.reason,
      by: staffName(a.staff),
    });
  }

  for (const c of campaignAwards) {
    entries.push({
      kind: "campaign",
      id: c.id,
      at: c.createdAt.toISOString(),
      points: c.campaign.addToTotal ? c.points : 0,
      affectsBalance: c.campaign.addToTotal,
      title: c.campaign.name,
      detail: c.campaign.addToTotal
        ? c.reason
        : `${c.points} pts to the house only — not added to this student's balance`,
      by: staffName(c.staff),
    });
  }

  for (const g of bulldogs) {
    entries.push({
      kind: "bulldog",
      id: g.id,
      at: g.observedDate.toISOString(),
      points: 0,
      affectsBalance: false,
      title: `Golden Bulldog — ${g.category.name}`,
      detail: g.description,
      by: staffName(g.staff),
    });
  }

  entries.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : b.id - a.id));

  // Reconciliation. Admin edits to a student's balance on the Manage Students
  // page write totalPoints directly and leave no row behind, and so do the
  // point reset and year reset tools. When the ledger doesn't add up to the
  // stored balance, that difference is what those untracked changes account
  // for — surfacing it is the honest answer to "my points are wrong".
  const credits = entries
    .filter((e) => e.affectsBalance && e.points > 0)
    .reduce((n, e) => n + e.points, 0);
  const debits = entries
    .filter((e) => e.affectsBalance && e.points < 0)
    .reduce((n, e) => n + e.points, 0);
  const accounted = credits + debits;
  const unexplained = student.totalPoints - accounted;

  const spentAllTime = orders
    .filter((o) => o.status !== "cancelled")
    .reduce((n, o) => n + o.totalPoints, 0);

  return NextResponse.json({
    student,
    entries,
    summary: {
      orderCount: orders.filter((o) => o.status !== "cancelled").length,
      cancelledCount: orders.filter((o) => o.status === "cancelled").length,
      awaitingPickup: orders.filter((o) => o.status === "approved").length,
      awaitingApproval: orders.filter((o) => o.status === "pending").length,
      spentAllTime,
      credits,
      debits,
      accounted,
      unexplained,
      storedBalance: student.totalPoints,
      lifetimePoints: student.lifetimePoints,
    },
  });
}
