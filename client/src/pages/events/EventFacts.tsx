import { formatRupees, type ScheduledEvent } from "@fest/shared";
import type { ReactNode } from "react";
import { Phones } from "../../components/Phones";
import { formatRange } from "../../lib/time";

// What visitors can know about an event: the description, then when, where, by whom and the price.
export function EventFacts({ event, passNote }: { event: ScheduledEvent; passNote?: string | null | undefined }) {
  const { description, visibility, pricePaise, peoplePerPass, organiser, phones, venue, startsAt, endsAt } = event;
  const facts: { label: string; value: ReactNode }[] = [
    { label: "When", value: startsAt && endsAt ? formatRange(startsAt, endsAt) : "To be announced" },
    { label: "Where", value: venue ?? "To be announced" },
    { label: "By", value: organiser },
    {
      label: "Pass",
      value: `${visibility === "private" ? "Only for people the club adds" : pricePaise > 0 ? formatRupees(pricePaise) : "Free"}${
        peoplePerPass > 1 ? `, for up to ${peoplePerPass} people together` : ""
      }${passNote ? ` · ${passNote}` : ""}`,
    },
    ...(phones.length > 0 ? [{ label: "Contact", value: <Phones phones={phones} /> }] : []),
  ];
  return (
    <>
      <p className={`mt-3 whitespace-pre-line wrap-break-word ${description ? "" : "text-ink-soft"}`}>{description ?? "No description yet."}</p>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-line pt-4 text-sm">
        {facts.map(({ label, value }) => (
          <div key={label} className="contents">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="min-w-0 font-medium wrap-break-word">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
