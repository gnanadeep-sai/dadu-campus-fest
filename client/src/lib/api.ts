import type { z } from "zod";

// T is worked out from the schema passed in, so callers get a typed result
// that has also been checked at runtime.
export async function apiGet<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const res = await fetch(`/api${path}`);
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return schema.parse(await res.json());
}
