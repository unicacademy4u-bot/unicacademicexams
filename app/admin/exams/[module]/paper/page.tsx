"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import PaperEditor from "@/components/admin/PaperEditor";
import { PageHead } from "@/components/admin/ui";

export default function PaperPage() {
  const { module } = useParams<{ module: string }>();
  return (
    <>
      <PageHead title="Question paper" sub={`${module} — crop questions from a PDF or upload images, then set each question's type and section.`}>
        <Link href={`/admin/exams/${module}/preview`} className="btn-ghost">Preview full paper</Link>
        <Link href="/admin/exams" className="btn-ghost">← All exams</Link>
        <Link href={`/admin/exams/${module}`} className="btn-ghost">Answer key &amp; results</Link>
      </PageHead>
      <PaperEditor module={module} />
    </>
  );
}
