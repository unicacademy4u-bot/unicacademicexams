import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import AdminShell from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "student") redirect("/dashboard");
  return <AdminShell user={{ name: user.name, role: user.role, roles: user.roles }}>{children}</AdminShell>;
}
