import { type EventPage as Event, formatRupees, LIMITS, type PassHolder } from "@fest/shared";
import { useState } from "react";
import { ArrowIcon, DeleteIcon } from "../../components/icons";
import { deleteButton, rowTexts, toolbarButton, toolbarSearch } from "../../components/styles";
import { Badge } from "../bookings/Badge";

const SEARCH_FROM = 6; // people. Fewer are found faster by looking

interface PassHoldersProps {
  event: Event;
  onRemove?: ((pass: PassHolder) => void) | undefined;
  isBusy: boolean;
}

// Everyone with a pass, one row per person, however many passes they have.
export function PassHolders({ event, onRemove, isBusy }: PassHoldersProps) {
  const [search, setSearch] = useState("");
  if (event.people.length === 0) {
    return <p className="p-4 text-ink-soft">{event.visibility === "private" ? "Nobody has been added yet." : "Nobody has a pass yet."}</p>;
  }
  const people = new Map<string, PassHolder[]>();
  for (const pass of event.people) people.set(pass.email, [...(people.get(pass.email) ?? []), pass]);
  const words = search.trim().toLowerCase();
  const found = [...people.values()].filter(([first]) => first && `${first.name} ${first.email}`.toLowerCase().includes(words));
  return (
    <>
      {people.size >= SEARCH_FROM && (
        <div className="border-b border-line p-3 text-sm">
          <input
            type="search"
            aria-label="Search people with a pass"
            placeholder="Search by name or email"
            value={search}
            maxLength={LIMITS.search}
            onChange={(typed) => setSearch(typed.target.value)}
            className={toolbarSearch}
          />
        </div>
      )}
      {found.length === 0 && <p className="p-4 text-ink-soft">Nobody matches.</p>}
      <ul className="divide-y divide-line">
        {found.map((passes) => (
          <Person key={passes[0]?.email} passes={passes} cancelled={event.cancelled} onRemove={onRemove} isBusy={isBusy} />
        ))}
      </ul>
    </>
  );
}

function Person({ passes, cancelled, onRemove, isBusy }: { passes: PassHolder[]; cancelled: boolean } & Pick<PassHoldersProps, "onRemove" | "isBusy">) {
  const [open, setOpen] = useState(false);
  const [first] = passes;
  if (!first) return null;
  const who = (
    <div className={`${rowTexts} xl:grid-cols-2`}>
      <p className="font-medium wrap-break-word">{first.name}</p>
      {first.name !== first.email && <p className="text-ink-soft wrap-anywhere">{first.email}</p>}
    </div>
  );
  if (passes.length === 1) {
    return (
      <li className="flex items-center justify-between gap-4 px-4 py-2 text-sm">
        {who}
        <PassState pass={first} cancelled={cancelled} onRemove={onRemove} isBusy={isBusy} />
      </li>
    );
  }
  const used = passes.filter(({ checkedInAt }) => checkedInAt).length;
  return (
    <li className="text-sm">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 w-full items-center justify-between gap-4 px-4 py-2 text-left -outline-offset-2 hover:bg-subtle">
        {who}
        <span className="flex shrink-0 items-center gap-3 text-ink-soft tabular-nums">
          {passes.length} passes{used > 0 && `, ${used} used`}
          <ArrowIcon direction={open ? "down" : "right"} />
        </span>
      </button>
      {open && (
        <ul className="mb-2 ml-4 border-l border-line-strong">
          {passes.map((pass, i) => (
            <li key={pass.id} className="flex items-center justify-between gap-4 pr-4 pl-4">
              <span className="text-ink-soft">Pass {i + 1}</span>
              <PassState pass={pass} cancelled={cancelled} onRemove={onRemove} isBusy={isBusy} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function PassState({ pass, cancelled, onRemove, isBusy }: { pass: PassHolder; cancelled: boolean } & Pick<PassHoldersProps, "onRemove" | "isBusy">) {
  const { name, people, paidPaise, checkedInAt } = pass;
  const facts = [people > 1 && `Up to ${people} people`, paidPaise > 0 && (cancelled ? "Refunded" : `Paid ${formatRupees(paidPaise)}`)].filter(Boolean).join(" · ");
  return (
    <div className="flex min-h-10 shrink-0 items-center gap-3 text-right text-ink-soft tabular-nums">
      {facts && <span>{facts}</span>}
      {checkedInAt ? (
        <Badge look="good" label="Let in" />
      ) : (
        onRemove &&
        (paidPaise > 0 ? (
          <button type="button" aria-label={`Refund ${name}`} disabled={isBusy} onClick={() => onRemove(pass)} className={`${toolbarButton} text-ink`}>
            Refund
          </button>
        ) : (
          <button type="button" aria-label={`Remove ${name}`} disabled={isBusy} onClick={() => onRemove(pass)} className={deleteButton}>
            <DeleteIcon />
          </button>
        ))
      )}
    </div>
  );
}
