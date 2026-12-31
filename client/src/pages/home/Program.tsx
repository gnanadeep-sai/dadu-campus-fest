import type { ScheduleItem } from "@fest/shared";
import { Link } from "react-router";
import { Loading } from "../../components/Loading";
import { BigTime } from "../../components/Poster";
import { rowOpener } from "../../components/styles";
import { useSchedule } from "../../lib/events";
import { formatDay } from "../../lib/time";

const SHOWN = 5; // the schedule has them all
const groupOf = ({ startsAt }: ScheduleItem) => (!startsAt ? "" : Date.parse(startsAt) <= Date.now() ? "On now" : formatDay(startsAt));
const detailsOf = ({ id }: ScheduleItem) => `/events?event=${id}`;

// What is on now and what comes next, day by day, with large times like on a poster.
export function Program() {
  const { data, isError, refetch } = useSchedule();
  if (!data) return <Loading what="the events" failed={isError} onRetry={refetch} />;
  const planned = data.filter(({ startsAt }) => startsAt !== null);
  const next = planned.slice(0, SHOWN);
  const days = [...new Set(next.map(groupOf))];
  return (
    <section className="mt-8">
      {/* On a computer the days stand beside each other */}
      <div className={days.length > 1 ? "gap-x-10 xl:grid xl:grid-cols-2" : ""}>
        {days.map((day) => (
          <div key={day} className="mb-6">
            <h2 className="mb-3 text-3xl font-extrabold tracking-tight">{day}</h2>
            <ul className="divide-y divide-line-strong border-y border-line-strong">
              {next.filter((event) => groupOf(event) === day).map((event) => (
                <li key={event.id} className="relative flex items-center gap-4 py-3 hover:bg-subtle">
                  <p className="w-28 shrink-0 sm:w-36">{event.startsAt && <BigTime at={event.startsAt} />}</p>
                  <div className="min-w-0">
                    <h3 className="text-lg font-semibold wrap-break-word">
                      <Link to={detailsOf(event)} className={rowOpener}>
                        {event.name}
                      </Link>
                    </h3>
                    <p className="text-sm wrap-break-word text-ink-soft">
                      {event.venue} · {event.organiser}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {planned.length === 0 && <p className="mb-3 text-ink-soft">{data.length === 0 ? "No events have been announced yet." : "No event has a time yet."}</p>}
      <Link to="/events" className="font-medium text-brand-ink hover:underline">
        See the whole schedule
      </Link>
    </section>
  );
}
