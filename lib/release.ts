/** A result is visible to students only when the key is published AND (if a release time was set) that moment has arrived — the same instant for everyone. */
export const isReleased = (k: { published: boolean; release_at?: string | null } | null | undefined) =>
  !!k && k.published && (!k.release_at || new Date(k.release_at).getTime() <= Date.now());
