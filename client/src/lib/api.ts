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

async function send<T>(method: string, path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return readReply(res, schema);
}

export const apiPost = <T>(path: string, body: unknown, schema: z.ZodType<T>) =>
  send("POST", path, body, schema);

export const apiPatch = <T>(path: string, body: unknown, schema: z.ZodType<T>) =>
  send("PATCH", path, body, schema);

export const apiDelete = (path: string) => send("DELETE", path, {}, z.null());

// For a reply that arrives as several lines of JSON over a few seconds. Every line is checked
// and passed on as soon as it is complete.
export async function apiLines<T>(
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
  signal: AbortSignal,
  onLine: (line: T) => void,
): Promise<void> {
  const res = await fetch(`/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    await readReply(res, z.never()); // throws the server's message
    return;
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let waiting = ""; // the start of a line whose end has not arrived yet
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    const lines = (waiting + part.value).split("\n");
    waiting = lines.pop() ?? "";
    for (const line of lines) onLine(schema.parse(JSON.parse(line)));
  }
}
