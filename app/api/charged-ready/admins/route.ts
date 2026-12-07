import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { crAdminConfig } from "@/lib/charged-ready/config";

// Manage "C&R admins": teachers/power users granted the Charged & Ready pages.
// Admin only.
export async function POST(req: Request) {
  const session = await auth();
  if (!(await crAdminConfig(session?.user))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const schoolId = session!.user.schoolId!;
  const { email } = await req.json();
  if (!email || typeof email !== "string" || !email.includes("@")) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }
  const staff = await prisma.staff.findFirst({ where: { schoolId, googleEmail: email.trim().toLowerCase() } });
  if (!staff) {
    return NextResponse.json({ error: "No staff account found with that email — add them as staff first." }, { status: 404 });
  }
  if (staff.role === "admin") {
    return NextResponse.json({ error: "Admins already have Charged & Ready access." }, { status: 400 });
  }
  try {
    const grant = await prisma.crStaffGrant.create({
      data: { schoolId, staffId: staff.id, createdByStaffId: session!.user.staffId ?? null },
    });
    return NextResponse.json({
      id: grant.id,
      staffId: staff.id,
      name: `${staff.firstName ?? ""} ${staff.lastName ?? ""}`.trim() || staff.googleEmail,
      email: staff.googleEmail,
    });
  } catch {
    return NextResponse.json({ error: "That person is already a C&R admin" }, { status: 409 });
  }
}
