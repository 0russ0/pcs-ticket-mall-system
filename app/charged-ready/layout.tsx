import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { hasCrAccess } from "@/lib/charged-ready/config";

// Charged & Ready add-on. Visible to admins and C&R admins only.
export default async function ChargedReadyLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  // Hidden entirely unless the add-on is on for this school and the user has access.
  if (!(await hasCrAccess(session?.user))) notFound();
  const isAdmin = session?.user?.role === "admin";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Charged &amp; Ready</h1>
          <p className="text-sm text-gray-500">Chromebook charging and battery health for student devices</p>
        </div>
        <nav className="flex gap-1 text-sm">
          <Link href="/charged-ready" className="px-3 py-1.5 rounded-md bg-white border border-gray-200 hover:bg-gray-50">
            Overview
          </Link>
          {isAdmin && (
            <Link href="/charged-ready/settings" className="px-3 py-1.5 rounded-md bg-white border border-gray-200 hover:bg-gray-50">
              Settings
            </Link>
          )}
        </nav>
      </div>
      {children}
    </div>
  );
}
