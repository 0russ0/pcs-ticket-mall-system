import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function DELETE(_req: Request, { params }: { params: Promise<{ productId: string }> }) {
  const session = await auth();
  if (!session?.user || session.user.role !== "student") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const studentId = session.user.studentId!;
  const { productId } = await params;

  await prisma.wishlistItem.deleteMany({ where: { studentId, productId: Number(productId) } });

  return NextResponse.json({ success: true });
}
