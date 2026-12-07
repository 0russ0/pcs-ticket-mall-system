import { NextResponse } from "next/server";
import { runCollectorForAllSchools } from "@/lib/charged-ready/collector";
import { addonDeployed, isMissingTable } from "@/lib/charged-ready/config";

// Charged & Ready battery collector. Called on a schedule with
// `Authorization: Bearer CRON_SECRET`. Pulls data only for schools that have
// the add-on enabled and their collector switched on; otherwise does nothing.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!addonDeployed()) return NextResponse.json({ status: "skipped", reason: "Charged & Ready is not enabled on this deployment" });
  const trigger = new URL(req.url).searchParams.get("trigger") === "github" ? "github" : "vercel";
  try {
    const results = await runCollectorForAllSchools(trigger);
    const failed = results.some((r) => r.status === "failed");
    return NextResponse.json({ schools: results.length, results }, { status: failed ? 500 : 200 });
  } catch (e) {
    if (isMissingTable(e)) return NextResponse.json({ status: "skipped", reason: "Charged & Ready tables not created yet" });
    return NextResponse.json({ status: "failed", error: (e as Error).message }, { status: 500 });
  }
}
