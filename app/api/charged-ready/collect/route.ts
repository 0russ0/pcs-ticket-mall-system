import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { runCollector } from "@/lib/charged-ready/collector";
import { CR_SCHOOL_ID, isMissingTable } from "@/lib/charged-ready/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// "Run now" button. Admin only; works even while the hourly schedule is off,
// so the collector can be tested before it is switched on.
export async function POST() {
  const session = await auth();
  if (session?.user?.role !== "admin" || session.user.schoolId !== CR_SCHOOL_ID) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json(await runCollector({ trigger: "manual", force: true }));
  } catch (e) {
    if (isMissingTable(e)) return NextResponse.json({ status: "skipped", reason: "Charged & Ready tables not created yet" });
    return NextResponse.json({ status: "failed", errors: [(e as Error).message] }, { status: 500 });
  }
}
