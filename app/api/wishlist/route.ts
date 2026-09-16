import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user || session.user.role !== "student") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const studentId = session.user.studentId!;

  const items = await prisma.wishlistItem.findMany({
    where: { studentId },
    include: { product: true },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(items.map((i) => ({
    id: i.id,
    productId: i.productId,
    createdAt: i.createdAt,
    product: {
      id: i.product.id,
      name: i.product.name,
      description: i.product.description,
      pointsCost: i.product.pointsCost,
      category: i.product.category,
      imageUrl: i.product.imageUrl,
      isActive: i.product.isActive,
      inventoryLimit: i.product.inventoryLimit,
      inventoryAvailable: i.product.inventoryAvailable,
    },
  })));
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user || session.user.role !== "student") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const schoolId = session.user.schoolId!;
  const studentId = session.user.studentId!;
  const body = await req.json();
  const productId = Number(body.product_id);

  const product = await prisma.product.findFirst({ where: { id: productId, schoolId, isActive: true } });
  if (!product) return NextResponse.json({ error: "Item not found" }, { status: 404 });

  const item = await prisma.wishlistItem.upsert({
    where: { studentId_productId: { studentId, productId } },
    create: { studentId, productId },
    update: {},
  });

  return NextResponse.json(item, { status: 201 });
}
