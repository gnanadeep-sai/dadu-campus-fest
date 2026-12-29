import { type AddMemberResult, type CurrentUser, isBitsEmail } from "@fest/shared";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Transaction } from "../../db";
import { eventHelpers, passes, roles, users } from "../../db/schema";
import { randomCode } from "../../random-code";
import { record, thisIsAbout } from "../activity/record";
import { isDemoAccount, isMadeUp } from "../auth/demo";
import { type Outcome, refuse, type Refusal } from "../bookings/bookings";
import { refundPasses } from "../wallet/wallet";
import { lockOwn } from "./events";

type Results = { ok: true; results: AddMemberResult[] } | Refusal;
type Give = (userIds: string[]) => Promise<{ id: string | null }[]>; // the ids that were new

// One result per email, so good emails go through even when others have mistakes.
async function addByEmail(tx: Transaction, club: CurrentUser, typed: string[], texts: { done: string; already: string; unknown: string }, give: Give) {
  const emails = [...new Set(typed.map((email) => email.toLowerCase()))].filter(Boolean);
  const problems = new Map<string, string>();
  for (const email of emails) {
    if (!z.email().safeParse(email).success) problems.set(email, "Not a valid email");
    // Anyone can open the demo club, so it must never learn about or add real people.
    else if (isDemoAccount(club.email) && !isMadeUp(email)) problems.set(email, "The demo club can only add made-up people (@example.com)");
    else if (email === club.email.toLowerCase()) problems.set(email, "This is you");
  }
  const good = emails.filter((email) => !problems.has(email));

  // Everyone with a BITS email may sign in as a student, so they can be added before they first do.
  const [student] = await tx.select({ id: roles.id }).from(roles).where(eq(roles.name, "student"));
  const bits = good.filter(isBitsEmail);
  if (student && bits.length > 0) await tx.insert(users).values(bits.map((email) => ({ email, roleId: student.id }))).onConflictDoNothing();

  const lowerEmail = sql<string>`lower(${users.email})`;
  const found = await tx.select({ id: users.id, email: lowerEmail }).from(users).where(and(inArray(lowerEmail, good), isNull(users.removedAt)));
  const added = new Set(found.length > 0 ? (await give(found.map(({ id }) => id))).map(({ id }) => id) : []);
  const idOf = new Map(found.map(({ id, email }) => [email, id]));

  return emails.map((email): AddMemberResult => {
    const problem = problems.get(email);
    const id = idOf.get(email);
    if (problem || !id) return { email, status: "failed", message: problem ?? texts.unknown };
    return added.has(id) ? { email, status: "added", message: texts.done } : { email, status: "unchanged", message: texts.already };
  });
}

// Private events only: everyone added gets a pass. Those without an account can be asked for as guests.
export function addPeople(club: CurrentUser, eventId: string, emails: string[]): Promise<Results> {
  return db.transaction(async (tx) => {
    const open = await lockOwn(tx, club.id, eventId);
    if (!open.ok) return open;
    if (open.event.visibility !== "private") return refuse(409, "People get their own passes for a public event");
    const texts = { done: "Has a pass now", already: "Already has a pass", unknown: "Has no account. Ask for them as a guest instead" };
    const results = await addByEmail(tx, club, emails, texts, async (userIds) => {
      // One each. The event is locked, so nobody else can add the same person meanwhile.
      const holders = await tx.select({ id: passes.userId }).from(passes).where(and(eq(passes.eventId, eventId), inArray(passes.userId, userIds)));
      const newIds = userIds.filter((userId) => !holders.some(({ id }) => id === userId));
      if (newIds.length === 0) return [];
      const given = await tx.insert(passes).values(newIds.map((userId) => ({ eventId, userId, people: open.event.peoplePerPass, code: randomCode() }))).returning({ id: passes.userId });
      await record(tx, given.map(({ id }) => ({ action: "passes.give", personId: id, eventId })));
      return given;
    });
    return { ok: true, results };
  });
}

// Takes an unused pass away. If it was paid for, the money goes back to the wallet.
export function removePerson(club: CurrentUser, eventId: string, passId: string): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const open = await lockOwn(tx, club.id, eventId);
    if (!open.ok) return open;
    // Locked, so nobody can be let in with it until it is gone.
    const [pass] = await tx.select().from(passes).where(and(eq(passes.id, passId), eq(passes.eventId, eventId))).for("update");
    if (!pass) return refuse(404, "This pass no longer exists");
    thisIsAbout({ personId: pass.userId });
    if (pass.checkedInAt) return refuse(409, "This pass was already used");
    if (pass.paymentId) await refundPasses(tx, eq(passes.id, passId));
    await tx.delete(passes).where(eq(passes.id, passId));
    await record(tx, { action: "passes.remove", personId: pass.userId, eventId });
    return { ok: true, id: passId };
  });
}

// Helpers may scan passes for this event and nothing else.
export function addHelpers(club: CurrentUser, eventId: string, emails: string[]): Promise<Results> {
  return db.transaction(async (tx) => {
    const open = await lockOwn(tx, club.id, eventId);
    if (!open.ok) return open;
    const texts = { done: "Can scan passes now", already: "Can already scan passes", unknown: "Has no account, so they cannot sign in to scan" };
    const results = await addByEmail(tx, club, emails, texts, async (userIds) => {
      const added = await tx.insert(eventHelpers).values(userIds.map((userId) => ({ eventId, userId }))).onConflictDoNothing().returning({ id: eventHelpers.userId });
      await record(tx, added.map(({ id }) => ({ action: "events.helper-add", personId: id, eventId })));
      return added;
    });
    return { ok: true, results };
  });
}

export function removeHelper(club: CurrentUser, eventId: string, userId: string): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const open = await lockOwn(tx, club.id, eventId);
    if (!open.ok) return open;
    const removed = await tx.delete(eventHelpers).where(and(eq(eventHelpers.eventId, eventId), eq(eventHelpers.userId, userId))).returning();
    if (removed.length > 0) await record(tx, { action: "events.helper-remove", personId: userId, eventId });
    return { ok: true, id: userId };
  });
}
