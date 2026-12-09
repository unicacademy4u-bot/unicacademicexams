import "server-only";

type Who = { programmeId: number | null; batchId: number | null };

/**
 * Hasura "where" for things that can be aimed at everyone / one programme / one batch (exams, tasks, announcements):
 * visible when (programme is empty or mine) AND (batch is empty or mine).
 */
export const audience = (u: Who) => ({
  _and: [
    { _or: [{ programme_id: { _is_null: true } }, ...(u.programmeId ? [{ programme_id: { _eq: u.programmeId } }] : [])] },
    { _or: [{ batch_id: { _is_null: true } }, ...(u.batchId ? [{ batch_id: { _eq: u.batchId } }] : [])] },
  ],
});

/** Classes must be aimed at my batch, or at my whole programme (batch empty). Old classes with no target are not shown. */
export const classAudience = (u: Who) => ({
  _or: [
    ...(u.batchId ? [{ batch_id: { _eq: u.batchId } }] : []),
    ...(u.programmeId ? [{ _and: [{ batch_id: { _is_null: true } }, { programme_id: { _eq: u.programmeId } }] }] : []),
  ],
});

export const canSee = (t: { programme_id: number | null; batch_id: number | null }, u: Who) =>
  ((t.programme_id ?? null) === null || t.programme_id === u.programmeId) && ((t.batch_id ?? null) === null || t.batch_id === u.batchId);
