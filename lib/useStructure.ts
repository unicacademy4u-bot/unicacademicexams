"use client";
import { useApi } from "@/lib/client";

export type Programme = { programme_id: number; code: string; name: string; active: boolean };
export type Batch = { batch_id: number; programme_id: number; year_id: number | null; code: string; name: string; active: boolean; students: number; start_date: string | null; end_date: string | null; capacity: number | null };
export type Subject = { subject_id: number; code: string; name: string; active: boolean };
export type Year = { year_id: number; name: string; start_date: string; end_date: string; is_current: boolean };

/** Programmes, batches, subjects and academic years — loaded once per page and used by every dropdown. */
export function useStructure() {
  const a = useApi<{ years: Year[]; batches: Batch[]; subjects: Subject[] }>("/api/admin/academics");
  const p = useApi<{ programmes: Programme[] }>("/api/admin/programmes");
  return {
    programmes: p.data?.programmes ?? [], batches: a.data?.batches ?? [], subjects: a.data?.subjects ?? [], years: a.data?.years ?? [],
    loading: a.loading || p.loading, reload: () => { a.reload(); p.reload(); },
    programmeName: (id: number | null | undefined) => p.data?.programmes?.find((x) => x.programme_id === id)?.name ?? "",
    batchName: (id: number | null | undefined) => a.data?.batches?.find((x) => x.batch_id === id)?.name ?? "",
  };
}
