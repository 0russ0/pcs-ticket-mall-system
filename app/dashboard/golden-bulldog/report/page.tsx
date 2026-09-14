import { auth } from "@/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import GoldenBulldogReportClient from "./GoldenBulldogReportClient";

export default async function GoldenBulldogReportPage() {
  const session = await auth();
  if (!session?.user || !["admin", "power_user"].includes(session.user.role ?? "")) {
    redirect("/dashboard");
  }

  return (
    <div className="space-y-4">
      <Link href="/dashboard/golden-bulldog" className="text-sm text-gray-400 hover:text-blue-600">← Golden Bulldog</Link>
      <h1 className="text-2xl font-bold">🐾 Golden Bulldog Report</h1>
      <GoldenBulldogReportClient />
    </div>
  );
}
