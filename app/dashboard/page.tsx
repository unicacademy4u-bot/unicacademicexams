import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { listExamsForStudent, publicExam } from "@/lib/exams";
import Dashboard from "@/components/Dashboard";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!user.roles.includes("student")) redirect("/admin");
  const exams = (await listExamsForStudent(user)).map(publicExam);
  return <Dashboard user={{ name: user.name, stdId: user.stdId, className: user.className, role: user.role, roles: user.roles, programme: user.programmeName, batch: user.batchName }} exams={exams} />;
}
