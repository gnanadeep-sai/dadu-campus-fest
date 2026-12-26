import type { ErrorRequestHandler, RequestHandler } from "express";
import { z } from "zod";

// Errors Express raises for bad requests (malformed JSON, body too large) carry a
// 4xx status. Anything else is our fault and becomes a 500.
const clientErrorSchema = z.object({ status: z.number().int().min(400).max(499) });

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "Not found" });
};

// Express recognises an error handler by its four parameters, so _next must stay.
// Details go to the server log; the client only gets a generic message.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const clientError = clientErrorSchema.safeParse(err);
  if (clientError.success) {
    res.status(clientError.data.status).json({ error: "Invalid request" });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
};
