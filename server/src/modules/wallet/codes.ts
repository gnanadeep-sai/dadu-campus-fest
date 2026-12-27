import { createHash, randomInt } from "node:crypto";
import { PAY_CODE_LENGTH, PAY_CODE_LETTERS, PAY_CODE_SECONDS, type PayCode } from "@fest/shared";
import { db } from "../../db";
import { payCodes } from "../../db/schema";

export const hashCode = (code: string) => createHash("sha256").update(code).digest("hex");

// The code itself means nothing: no name, no amount. There are 30^12 possible ones and each
// lives for two minutes, so guessing one is hopeless.
export async function createPayCode(userId: string): Promise<PayCode> {
  const code = Array.from({ length: PAY_CODE_LENGTH }, () => PAY_CODE_LETTERS[randomInt(PAY_CODE_LETTERS.length)]).join("");
  const codeHash = hashCode(code);
  const expiresAt = new Date(Date.now() + PAY_CODE_SECONDS * 1000);
  await db
    .insert(payCodes)
    .values({ userId, codeHash, expiresAt })
    .onConflictDoUpdate({ target: payCodes.userId, set: { codeHash, expiresAt } });
  return { id: codeHash, code, expiresAt: expiresAt.toISOString() };
}
