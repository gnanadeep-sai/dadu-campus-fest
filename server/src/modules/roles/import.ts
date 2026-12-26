import { type ImportResult, MAX_PEOPLE, TOO_MANY_PEOPLE } from "@fest/shared";
import { listRoles } from "./roles";
import { addPeople } from "./members";

// Emails and role names never contain commas, so splitting on commas is enough here.
// Spreadsheet apps may add quotes around values, and a hidden mark at the start of the file.
function readRows(csv: string) {
  return csv
    .replace(/^\uFEFF/, "")
    .split(/\r\n|\n|\r/)
    .map((text, index) => ({
      line: index + 1,
      cells: text.split(",").map((cell) => cell.trim().replace(/^"(.*)"$/, "$1").trim()),
    }))
    .filter(({ cells }) => cells.some(Boolean));
}

// Reads lines of "mail,role". Each line succeeds or fails on its own.
export async function importMembers(
  csv: string,
  madeUpOnly: boolean,
): Promise<{ results: ImportResult[] } | { error: string }> {
  const rows = readRows(csv);
  const [first] = rows;
  if (first && /^e?-?mail$/i.test(first.cells[0] ?? "")) rows.shift(); // the heading line
  if (rows.length === 0) return { error: "This file has no people in it" };
  if (rows.length > MAX_PEOPLE) return { error: TOO_MANY_PEOPLE };

  const people = rows.map(({ line, cells: [email = "", role = "", ...extra] }) => ({
    line,
    email: email.toLowerCase(),
    roleName: role.toLowerCase(),
    wrongShape: !email || !role || extra.some(Boolean),
  }));

  const rolesByName = new Map((await listRoles()).map((role) => [role.name.toLowerCase(), role]));
  const rolesAsked = new Map<string, Set<string>>();
  for (const { email, roleName } of people) {
    rolesAsked.set(email, (rolesAsked.get(email) ?? new Set()).add(roleName));
  }

  const checked = people.map(({ line, email, roleName, wrongShape }) => {
    const role = rolesByName.get(roleName);
    let problem: string | undefined;
    if (wrongShape) problem = "Each line must be: mail,role";
    else if (!role) problem = `There is no role called "${roleName}"`;
    // Guessing which line is right could give someone the wrong access.
    else if ((rolesAsked.get(email)?.size ?? 0) > 1) problem = "This email is listed with different roles";
    return { line, email, role, problem };
  });

  const good = checked.flatMap(({ line, email, role, problem }) => (role && !problem ? [{ line, email, role }] : []));
  const added = await addPeople(good, madeUpOnly);
  const results: ImportResult[] = [
    ...good.flatMap(({ line }, index) => (added[index] ? [{ line, ...added[index] }] : [])),
    ...checked.flatMap(({ line, email, problem }) =>
      problem ? [{ line, email, status: "failed" as const, message: problem }] : [],
    ),
  ];
  return { results: results.sort((a, b) => a.line - b.line) };
}
