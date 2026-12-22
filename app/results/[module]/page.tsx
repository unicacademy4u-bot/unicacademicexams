import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import ResultReview from "@/components/ResultReview";

export const dynamic = "force-dynamic";

export default async function ResultPage({ params }: { params: { module: string } }) {
  const user = await currentUser().catch(() => null);
  if (!user) redirect("/login");
  return (
    <main className="min-h-screen px-4 py-6 lg:px-8">
      <ResultReview module={params.module} endpoint={`/api/results?module=${params.module}`} backHref="/dashboard" />
    </main>
  );
}
