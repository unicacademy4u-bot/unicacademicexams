"use client";
import { useParams } from "next/navigation";
import ResultReview from "@/components/ResultReview";

export default function StaffReview() {
  const { module, sid } = useParams<{ module: string; sid: string }>();
  return <ResultReview staff module={module} endpoint={`/api/admin/exams/${module}/review?sid=${encodeURIComponent(sid)}`} backHref={`/admin/exams/${module}`} />;
}
