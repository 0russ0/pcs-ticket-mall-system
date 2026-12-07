import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { runCollector } from "@/lib/charged-ready/collector";
import { crAdminConfig } from "@/lib/charged-ready/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// "Pull data now" button: the signed-in admin's own school only. Works even
// while the hourly collector is switched off, so the connection can be tested.
export async function POST() {
  const session = await auth();
  const cfg = await crAdminConfig(session?.user);
  if (!cfg) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    return NextResponse.json(await runCollector(cfg, { trigger: "manual" }));
  } catch (e) {
    return NextResponse.json({ status: "failed", errors: [(e as Error).message] }, { status: 500 });
  }
}
