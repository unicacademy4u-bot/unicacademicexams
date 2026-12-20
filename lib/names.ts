/** People's names are always stored and shown in CAPITAL letters, with single spaces. */
export const properName = (s: unknown): string => String(s ?? "").replace(/\s+/g, " ").trim().toLocaleUpperCase("en-IN");
