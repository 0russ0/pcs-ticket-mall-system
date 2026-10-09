import { auth } from "@/auth";
import { redirect } from "next/navigation";
import ReportsTabsClient from "./ReportsTabsClient";

export default async function PowerUserReportsPage() {
  const session = await auth();
  if (!session?.user || !["admin", "power_user"].includes(session.user.role ?? "")) {
    redirect("/dashboard");
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Reports</h1>
      <ReportsTabsClient />
    </div>
  );
}
