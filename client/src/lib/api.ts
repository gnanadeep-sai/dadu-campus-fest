import { z } from "zod";

const errorSchema = z.object({ error: z.string() });

// T is worked out from the schema passed in, so callers get a typed result
// that has also been checked at runtime.
async function readReply<T>(res: Response, schema: z.ZodType<T>): Promise<T> {
  if (!res.ok) {
    // Use the server's own message when it sent one.
    const body = errorSchema.safeParse(await res.json().catch(() => null));
    throw new Error(body.success ? body.data.error : `Request failed (${res.status})`);
  }
  return schema.parse(await res.json());
}

export async function apiGet<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  return readReply(await fetch(`/api${path}`), schema);
}

export async function apiPost<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return readReply(res, schema);
}
