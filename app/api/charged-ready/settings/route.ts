import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { CR_SCHOOL_ID, setCrFlag, type CrSettingName } from "@/lib/charged-ready/config";

// Admin-only switches: collector on/off, points on/off, points preview mode.
export async function POST(req: Request) {
  const session = await auth();
  if (session?.user?.role !== "admin" || session.user.schoolId !== CR_SCHOOL_ID) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const allowed: CrSettingName[] = ["collectorEnabled", "pointsEnabled", "pointsPreview"];
  for (const name of allowed) {
    if (typeof body[name] === "boolean") await setCrFlag(name, body[name]);
  }
  return NextResponse.json({ ok: true });
}
