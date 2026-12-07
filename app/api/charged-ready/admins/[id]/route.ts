import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { crAdminConfig } from "@/lib/charged-ready/config";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!(await crAdminConfig(session?.user))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const { id } = await params;
  await prisma.crStaffGrant.deleteMany({ where: { id: Number(id), schoolId: session!.user.schoolId! } });
  return NextResponse.json({ ok: true });
}
