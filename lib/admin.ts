import "server-only";
export const pick = <T extends Record<string, any>>(o: T, keys: string[]) =>
  Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k] === "" ? null : o[k]]));
export const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
