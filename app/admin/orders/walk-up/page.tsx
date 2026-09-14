import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import WalkUpRoster from "@/components/WalkUpRoster";

export default async function WalkUpOrderPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "admin") {
    redirect("/dashboard");
  }

  const schoolId = session.user.schoolId!;

  const [homeroomRows, products] = await Promise.all([
    prisma.student.findMany({
      where: { schoolId },
      select: { homeroom: true },
      distinct: ["homeroom"],
      orderBy: { homeroom: "asc" },
    }),
    prisma.product.findMany({
      where: { schoolId, isActive: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
      select: { id: true, name: true, pointsCost: true, category: true, isActive: true, inventoryLimit: true, inventoryAvailable: true },
    }),
  ]);

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <Link href="/admin/orders" className="text-sm text-gray-400 hover:text-blue-600">← Approvals</Link>
      <div>
        <h1 className="text-2xl font-bold">🛒 In-Person Sale</h1>
        <p className="text-sm text-gray-500">
          Pick a homeroom to pull up its roster, then open a student&apos;s mall to mark what they&apos;re taking.
          Points and inventory are deducted immediately and the sale is marked completed — no approval step, no
          pickup queue, since the student is receiving the item right now.
        </p>
      </div>
      <WalkUpRoster homerooms={homeroomRows.map((r) => r.homeroom)} allProducts={products} />
    </div>
  );
}
