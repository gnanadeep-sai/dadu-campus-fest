import { formatRupees, type ScheduledEvent } from "@fest/shared";
import type { ReactNode } from "react";
import { MenuIcon, type menuIcons } from "../../components/icons";
import { Phones } from "../../components/Phones";
import { formatRange } from "../../lib/time";

type Fact = { label: string; icon: keyof typeof menuIcons; value: ReactNode };

// What visitors can know about an event: the description, then when, where, by whom and the price.
// "onPoster" leaves out what the coloured top of the popup already says.
export function EventFacts({ event, passNote, onPoster }: { event: ScheduledEvent; passNote?: string | null | undefined; onPoster?: boolean }) {
  const { description, visibility, pricePaise, peoplePerPass, organiser, phones, venue, startsAt, endsAt } = event;
  const place: Fact[] = [
    { label: "When", icon: "clock", value: startsAt && endsAt ? formatRange(startsAt, endsAt) : "To be announced" },
    { label: "Where", icon: "room", value: venue ?? "To be announced" },
    { label: "By", icon: "person", value: organiser },
  ];
  const contact: Fact = { label: "Contact", icon: "phone", value: <Phones phones={phones} /> };
  const facts: Fact[] = [
    ...(onPoster ? [] : place),
    {
      label: "Pass",
      icon: "pass",
      value: `${visibility === "private" ? "Only for people the club adds" : pricePaise > 0 ? formatRupees(pricePaise) : "Free"}${
        peoplePerPass > 1 ? `, for up to ${peoplePerPass} people together` : ""
      }${passNote ? ` · ${passNote}` : ""}`,
    },
    ...(phones.length > 0 ? [contact] : []),
  ];
  return (
    <>
      <p className={`mt-3 whitespace-pre-line wrap-break-word ${description ? "" : "text-ink-soft"}`}>{description ?? "No description yet."}</p>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-line pt-4 text-sm">
        {facts.map(({ label, icon, value }) => (
          <div key={label} className="contents">
            <dt className="flex items-center gap-2 self-start text-ink-soft">
              <MenuIcon name={icon} />
              {label}
            </dt>
            <dd className="min-w-0 font-medium wrap-break-word">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
