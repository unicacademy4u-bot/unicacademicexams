import "server-only";

/** POST a GraphQL request to Hasura. Server-only: the admin secret never reaches the browser. */
export async function hasura<T = any>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const url = process.env.HASURA_URL;
  const secret = process.env.HASURA_SECRET;
  if (!url || !secret) throw new Error("HASURA_URL / HASURA_SECRET are not configured");

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-hasura-admin-secret": secret },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });
  const json = await res.json();
  if (json.errors) throw new Error(json.errors.map((e: { message: string }) => e.message).join("; "));
  return json.data as T;
}
