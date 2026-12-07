import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { crAdminConfig } from "@/lib/charged-ready/config";

// School-admin switches for their own school: collector, points, preview mode.
// (Turning the add-on itself on/off for a school is not done here.)
export async function POST(req: Request) {
  const session = await auth();
  const cfg = await crAdminConfig(session?.user);
  if (!cfg) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = await req.json();
  const data: { collectorEnabled?: boolean; pointsEnabled?: boolean; pointsPreview?: boolean } = {};
  for (const k of ["collectorEnabled", "pointsEnabled", "pointsPreview"] as const) {
    if (typeof body[k] === "boolean") data[k] = body[k];
  }
  await prisma.crSchoolConfig.update({ where: { schoolId: cfg.schoolId }, data });
  return NextResponse.json({ ok: true });
}
