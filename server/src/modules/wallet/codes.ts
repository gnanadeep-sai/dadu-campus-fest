import { createHash } from "node:crypto";
import { PAY_CODE_SECONDS, type PayCode } from "@fest/shared";
import { db } from "../../db";
import { payCodes } from "../../db/schema";
import { randomCode } from "../../random-code";

export const hashCode = (code: string) => createHash("sha256").update(code).digest("hex");

// The code itself means nothing: no name, no amount. It lives for two minutes.
export async function createPayCode(userId: string): Promise<PayCode> {
  const code = randomCode();
  const codeHash = hashCode(code);
  const expiresAt = new Date(Date.now() + PAY_CODE_SECONDS * 1000);
  await db
    .insert(payCodes)
    .values({ userId, codeHash, expiresAt })
    .onConflictDoUpdate({ target: payCodes.userId, set: { codeHash, expiresAt } });
  return { id: codeHash, code, expiresAt: expiresAt.toISOString() };
}
