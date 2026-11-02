import { auth } from "@/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import StudentHistoryClient from "./StudentHistoryClient";

export default async function StudentHistoryPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "admin") redirect("/dashboard");

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <Link href="/admin/orders" className="text-sm text-gray-400 hover:text-blue-600">← Approvals</Link>
      <div>
        <h1 className="text-2xl font-bold">Student History</h1>
        <p className="text-sm text-gray-500">
          Every order and point award for one student, all the way back — the Approvals page only keeps the most recent 20 orders.
        </p>
      </div>
      <StudentHistoryClient />
    </div>
  );
}
