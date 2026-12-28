import { type ImportResult, isAttendee, MAX_PEOPLE, TOO_MANY_PEOPLE } from "@fest/shared";
import { readCsv } from "../../csv";
import { readMoment } from "../main-gate/entry-times";
import { listRoles } from "./roles";
import { addPeople } from "./members";

const TIME_HELP = 'Write check-in times like 2026-12-30 09:00, or leave them empty';

// Both empty means that the times stay as they are. If only one is empty, there is no limit on
// that side.
function readTimes(from: string, until: string) {
  if (!from && !until) return {};
  const earliest = from ? readMoment(from) : null;
  const latest = until ? readMoment(until) : null;
  if ((from && !earliest) || (until && !latest)) return { problem: TIME_HELP };
  if (earliest && latest && earliest >= latest) return { problem: "The latest check-in must be after the earliest" };
  return { times: { earliest, latest } };
}

// Reads lines of "mail,role", which for attendees may also have the earliest and latest check-in.
// Each line succeeds or fails on its own.
export async function importMembers(
  csv: string,
  madeUpOnly: boolean,
): Promise<{ results: ImportResult[] } | { error: string }> {
  const rows = readCsv(csv);
  const [first] = rows;
  if (first && /^e?-?mail$/i.test(first.cells[0] ?? "")) rows.shift(); // the heading line
  if (rows.length === 0) return { error: "This file has no people in it" };
  if (rows.length > MAX_PEOPLE) return { error: TOO_MANY_PEOPLE };

  const people = rows.map(({ line, cells: [email = "", role = "", from = "", until = "", ...extra] }) => ({
    line,
    email: email.toLowerCase(),
    roleName: role.toLowerCase(),
    ...readTimes(from, until),
    wrongShape: !email || !role || extra.some(Boolean),
  }));

  const rolesByName = new Map((await listRoles()).map((role) => [role.name.toLowerCase(), role]));
  const asked = new Map<string, Set<string>>();
  for (const { email, roleName, times } of people) {
    asked.set(email, (asked.get(email) ?? new Set()).add(JSON.stringify([roleName, times])));
  }

  const checked = people.map(({ line, email, roleName, wrongShape, times, problem: wrongTimes }) => {
    const role = rolesByName.get(roleName);
    let problem: string | undefined;
    if (wrongShape) problem = "Each line must be: mail,role,earliest check-in,latest check-in (the times are optional)";
    else if (!role) problem = `There is no role called "${roleName}"`;
    // Guessing which line is right could give someone the wrong access.
    else if ((asked.get(email)?.size ?? 0) > 1) problem = "This email is listed with different roles or times";
    else if (wrongTimes) problem = wrongTimes;
    else if (times && !isAttendee(role.name)) problem = "Only attendees have check-in times";
    return { line, email, role, times, problem };
  });

  const good = checked.flatMap(({ line, email, role, times, problem }) => (role && !problem ? [{ line, email, role, times }] : []));
  const added = await addPeople(good, madeUpOnly);
  const results: ImportResult[] = [
    ...good.flatMap(({ line }, index) => (added[index] ? [{ line, ...added[index] }] : [])),
    ...checked.flatMap(({ line, email, problem }) =>
      problem ? [{ line, email, status: "failed" as const, message: problem }] : [],
    ),
  ];
  return { results: results.sort((a, b) => a.line - b.line) };
}
