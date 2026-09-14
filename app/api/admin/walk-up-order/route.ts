import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { refreshLeaderboard } from "@/lib/leaderboard";

// Admin-only: rings up an in-person purchase on a student's behalf —
// e.g. a pop-up shop where the student never placed anything in a cart.
// Skips the pending/approve flow entirely: the order lands as "completed"
// immediately (the item is handed over on the spot, there's no pickup step)
// and points/inventory are deducted right away, same as a normal checkout.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user || session.user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const schoolId = session.user.schoolId!;
  const staffId = session.user.staffId!;

  const body = await req.json();
  const studentId = Number(body.student_id);
  const items: { product_id: number; quantity: number }[] = body.items;
  const notes: string | null = body.notes?.trim() || null;

  if (!studentId) {
    return NextResponse.json({ error: "No student selected" }, { status: 400 });
  }
  if (!items || items.length === 0) {
    return NextResponse.json({ error: "No items selected" }, { status: 400 });
  }

  const student = await prisma.student.findFirst({ where: { id: studentId, schoolId } });
  if (!student) return NextResponse.json({ error: "Student not found" }, { status: 404 });

  const productIds = items.map((i) => i.product_id);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, schoolId, isActive: true },
  });
  if (products.length !== productIds.length) {
    return NextResponse.json({ error: "One or more items are no longer available" }, { status: 400 });
  }

  let total = 0;
  for (const item of items) {
    const product = products.find((p) => p.id === item.product_id)!;
    if (item.quantity < 1) {
      return NextResponse.json({ error: "Invalid quantity" }, { status: 400 });
    }
    if (product.inventoryLimit !== null && (product.inventoryAvailable ?? 0) < item.quantity) {
      return NextResponse.json({ error: `Not enough "${product.name}" in stock` }, { status: 400 });
    }
    total += product.pointsCost * item.quantity;
  }

  try {
    const order = await prisma.$transaction(async (tx) => {
      const fresh = await tx.student.findUnique({ where: { id: studentId } });
      if (!fresh || fresh.totalPoints < total) {
        throw new Error("INSUFFICIENT_POINTS");
      }

      for (const item of items) {
        const product = products.find((p) => p.id === item.product_id)!;
        if (product.inventoryLimit !== null) {
          const freshProduct = await tx.product.findUnique({ where: { id: product.id }, select: { inventoryAvailable: true } });
          if ((freshProduct?.inventoryAvailable ?? 0) < item.quantity) {
            throw new Error(`OUT_OF_STOCK:${product.name}`);
          }
          await tx.product.update({
            where: { id: product.id },
            data: { inventoryAvailable: { decrement: item.quantity } },
          });
        }
      }

      await tx.student.update({
        where: { id: studentId },
        data: { totalPoints: { decrement: total } },
      });

      const now = new Date();
      return tx.order.create({
        data: {
          schoolId,
          studentId,
          totalPoints: total,
          status: "completed",
          submittedAt: now,
          approvedAt: now,
          approvedBy: staffId,
          completedAt: now,
          completedBy: staffId,
          createdByStaffId: staffId,
          notes,
          items: {
            create: items.map((item) => {
              const product = products.find((p) => p.id === item.product_id)!;
              return {
                productId: item.product_id,
                quantity: item.quantity,
                pointsPerItem: product.pointsCost,
              };
            }),
          },
        },
        include: { items: { include: { product: true } }, student: true },
      });
    });

    await refreshLeaderboard(schoolId);

    return NextResponse.json(order);
  } catch (err) {
    if (err instanceof Error && err.message === "INSUFFICIENT_POINTS") {
      return NextResponse.json({ error: "Student doesn't have enough points for this order" }, { status: 400 });
    }
    if (err instanceof Error && err.message.startsWith("OUT_OF_STOCK:")) {
      return NextResponse.json({ error: `Not enough "${err.message.split(":")[1]}" in stock` }, { status: 400 });
    }
    throw err;
  }
}
