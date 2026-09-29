import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const session = await auth();
  if (session?.user?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const schoolId = session.user.schoolId!;
  const { email } = await req.json();

  if (!email || typeof email !== "string" || !email.includes("@")) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }

  const staff = await prisma.staff.findFirst({
    where: { schoolId, googleEmail: email.trim().toLowerCase() },
  });
  if (!staff) {
    return NextResponse.json({ error: "No staff account found with that email — add them as staff first." }, { status: 404 });
  }

  try {
    const grant = await prisma.pointDeductionPermission.create({
      data: { schoolId, staffId: staff.id },
    });
    return NextResponse.json({
      id: grant.id,
      staffId: staff.id,
      name: `${staff.firstName ?? ""} ${staff.lastName ?? ""}`.trim() || staff.googleEmail,
      email: staff.googleEmail,
    });
  } catch {
    return NextResponse.json({ error: "That teacher already has this permission" }, { status: 409 });
  }
}
