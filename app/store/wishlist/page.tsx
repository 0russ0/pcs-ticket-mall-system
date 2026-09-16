import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import WishlistClient from "./WishlistClient";

export default async function WishlistPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "student") {
    redirect("/dashboard");
  }

  const student = await prisma.student.findUnique({
    where: { id: session.user.studentId! },
    select: { totalPoints: true },
  });

  return <WishlistClient studentPoints={student?.totalPoints ?? 0} />;
}
