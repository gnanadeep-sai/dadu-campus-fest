import { createHash } from "node:crypto";

// Codes that let someone in or pay are stored only as this, so a leaked database gives none away.
export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
