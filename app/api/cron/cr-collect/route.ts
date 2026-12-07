import { NextResponse } from "next/server";
import { runCollector } from "@/lib/charged-ready/collector";
import { isMissingTable } from "@/lib/charged-ready/config";

// Charged & Ready battery collector. Called hourly by GitHub Actions and once a
// day by Vercel cron, both with `Authorization: Bearer CRON_SECRET`. Does
// nothing unless the collector is switched on in Charged & Ready settings.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const trigger = new URL(req.url).searchParams.get("trigger") === "github" ? "github" : "vercel";
  try {
    const result = await runCollector({ trigger });
    return NextResponse.json(result, { status: result.status === "failed" ? 500 : 200 });
  } catch (e) {
    if (isMissingTable(e)) return NextResponse.json({ status: "skipped", reason: "Charged & Ready tables not created yet" });
    return NextResponse.json({ status: "failed", error: (e as Error).message }, { status: 500 });
  }
}
