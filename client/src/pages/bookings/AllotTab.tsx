import { type AllotOrder, MAX_PRIORITY, type Venue, type WaitingRequest } from "@fest/shared";
import { useState } from "react";
import { field, mainButton, panelScroll, plainButton, toolbarButton } from "../../components/styles";
import { useFlexibleAction, useSearchPlan, useSetByHand, useWaitingRequests } from "../../lib/allotment";
import { useBookings, useVenues } from "../../lib/bookings";
import { formatDay, formatMinutes, formatTime } from "../../lib/time";
import { ByHandDialog } from "./ByHandDialog";
import { DraftView } from "./DraftView";
import { FlexibleItem } from "./FlexibleItem";
import { RejectDialog } from "./RejectDialog";

const orders: { value: AllotOrder; label: string }[] = [
  { value: "first", label: "First come, first served" },
  { value: "largest", label: "Most people first" },
  { value: "fewest", label: "Fewest options first" },
  { value: "random", label: "Random" },
];
const steps = ["Review", "Priority", "Allot"] as const;
type Step = (typeof steps)[number];

// The coordinator gives rooms to everyone at once: reject and set things by hand, put the
// important requests in order, and let the allotment do the rest.
export function AllotTab({ userId }: { userId: string }) {
  const requests = useWaitingRequests();
  const venues = useVenues();
  const { search, progress, stop } = useSearchPlan();
  const [step, setStep] = useState<Step>("Review");
  const [saved, setSaved] = useState(0);
  const [order, setOrder] = useState<AllotOrder>("first");
  const [respectOrder, setRespectOrder] = useState(false);

  const run = () => {
    setSaved(0);
    search.mutate({ order, goal: respectOrder ? "order" : "most" });
  };

  if (search.isPending) {
    return (
      <div className="p-8 text-center">
        <p role="status" className="text-base font-semibold">
          Looking for the best plan…
        </p>
        {/* Changes several times a second, so it is not read out to screen readers */}
        <p aria-hidden="true" className="mt-2 text-sm text-ink-soft tabular-nums">
          {progress
            ? `Tried ${progress.plans.toLocaleString("en-IN")} plans · ${progress.placed} of ${progress.total} requests placed`
            : "Collecting the requests"}
        </p>
        <button type="button" onClick={stop} className={`${plainButton} mt-5 text-sm`}>
          Stop
        </button>
      </div>
    );
  }
  if (search.data) {
    return (
      <DraftView
        draft={search.data}
        requests={requests.data ?? []}
        venues={venues.data ?? []}
        onSearchAgain={run}
        onDiscard={search.reset}
        onSaved={(total) => {
          setSaved(total);
          search.reset();
        }}
      />
    );
  }
  if (requests.isPending || venues.isPending) {
    return (
      <p role="status" className="p-4">
        Loading…
      </p>
    );
  }
  if (requests.isError || venues.isError) {
    return (
      <div role="alert" className="p-4">
        <p>Could not load the requests.</p>
        <button
          type="button"
          onClick={() => {
            requests.refetch();
            venues.refetch();
          }}
          className={`${mainButton} mt-3`}
        >
          Try again
        </button>
      </div>
    );
  }

  const next = steps[steps.indexOf(step) + 1];
  const shared = { requests: requests.data, venues: venues.data, userId };
  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3 text-sm">
        <ol className="flex gap-1">
          {steps.map((name, i) => (
            <li key={name}>
              <button
                type="button"
                aria-current={step === name ? "step" : undefined}
                onClick={() => setStep(name)}
                className={`rounded-md px-2.5 py-1.5 font-medium whitespace-nowrap sm:px-3 ${step === name ? "bg-brand-tint text-brand-ink" : "text-ink-soft hover:bg-subtle hover:text-ink"}`}
              >
                {i + 1}. {name}
              </button>
            </li>
          ))}
        </ol>
        {next && (
          <button type="button" onClick={() => setStep(next)} className={`${toolbarButton} max-sm:hidden`}>
            Next
          </button>
        )}
      </div>
      <div className={panelScroll}>
        {saved > 0 && (
          <p role="status" className="border-b border-line bg-brand-tint px-4 py-3 text-sm text-brand-ink">
            {saved === 1 ? "1 booking is" : `${saved} bookings are`} approved.
          </p>
        )}
        {step === "Review" && <ReviewStep {...shared} />}
        {step === "Priority" && <PriorityStep {...shared} />}
        {step === "Allot" && (
          <SearchStep
            {...shared}
            order={order}
            onOrder={setOrder}
            respectOrder={respectOrder}
            onRespectOrder={setRespectOrder}
            error={search.error}
            onSearch={run}
          />
        )}
      </div>
    </>
  );
}

interface StepProps {
  requests: WaitingRequest[];
  venues: Venue[];
  userId: string;
}

// Step 1: reject, set by hand, or mark as a priority. Requests that are left alone take part too.
function ReviewStep({ requests, venues, userId }: StepProps) {
  const action = useFlexibleAction();
  const save = useSetByHand();
  const [rejecting, setRejecting] = useState<WaitingRequest | null>(null);
  const [setting, setSetting] = useState<WaitingRequest | null>(null);
  return (
    <>
      <Problem error={action.error ?? save.error} />
      <p className="border-b border-line p-4 text-sm text-ink-soft">
        {requests.length === 0
          ? "No requests are waiting."
          : "Reject what should not happen, and set anything you want to decide yourself. Requests you leave alone take part too."}
      </p>
      <ul className="divide-y divide-line">
        {requests.map((request) => {
          const { id, byHand } = request;
          const isSet = isSetByHand(request);
          return (
            <FlexibleItem key={id} request={request} showRequester>
              {request.requestedBy.id === userId ? (
                <p className="text-ink-soft">Someone else has to decide your own request.</p>
              ) : (
                <>
                  {isSet && <p className="basis-full text-brand-ink wrap-break-word">Set by hand: {describe(request, venues)}</p>}
                  <button type="button" onClick={() => setSetting(request)} className={toolbarButton}>
                    {isSet ? "Change" : "Set by hand"}
                  </button>
                  <button type="button" disabled={action.isPending} onClick={() => setRejecting(request)} className={toolbarButton}>
                    Reject
                  </button>
                  <label
                    className="flex h-10 cursor-pointer items-center gap-2 px-2 has-disabled:cursor-default"
                    title={isSet ? "Requests set by hand are always in the priority list" : undefined}
                  >
                    <input
                      type="checkbox"
                      checked={byHand.priority !== null}
                      disabled={isSet || save.isPending}
                      onChange={(event) => save.mutate({ id, ...byHand, priority: event.target.checked ? 1 : null })}
                      className="size-4 accent-tick"
                    />
                    Priority
                  </label>
                </>
              )}
            </FlexibleItem>
          );
        })}
      </ul>
      {setting && <ByHandDialog request={setting} venues={venues} onClose={() => setSetting(null)} />}
      {rejecting && (
        <RejectDialog
          purpose={rejecting.purpose}
          requester={rejecting.requestedBy.name}
          onClose={() => setRejecting(null)}
          onReject={(reason) => action.mutate({ id: rejecting.id, type: "reject", reason })}
        />
      )}
    </>
  );
}

// Step 2: only the requests that were touched in step 1. Several can share a number.
function PriorityStep({ requests, venues, userId }: StepProps) {
  const save = useSetByHand();
  const chosen = requests
    .filter(({ byHand }) => byHand.priority !== null)
    .sort((a, b) => Number(isSettled(b)) - Number(isSettled(a)) || (a.byHand.priority ?? 0) - (b.byHand.priority ?? 0));
  // As many numbers as there are requests to put in order.
  const levels = Math.min(chosen.filter((request) => !isSettled(request)).length, MAX_PRIORITY);
  return (
    <>
      <Problem error={save.error} />
      <p className="border-b border-line p-4 text-sm text-ink-soft">
        {chosen.length === 0
          ? "Nothing was set by hand or marked as a priority. You can go on to the allotment."
          : "1 is served first. Requests with the same number are treated as equals."}
      </p>
      <ul className="divide-y divide-line">
        {chosen.map((request) => {
          const { id, purpose, requestedBy, byHand } = request;
          return (
            <li key={id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0 wrap-break-word">
                <span className="font-medium">{purpose}</span> · {requestedBy.name}
                <span className="mt-0.5 block text-ink-soft">{isSetByHand(request) ? describe(request, venues) : "Nothing set by hand"}</span>
              </div>
              {isSettled(request) ? (
                <span className="shrink-0 text-ink-soft" title="Its room and start are set, so it goes before everything else">
                  Settled
                </span>
              ) : (
                <select
                  aria-label={`Priority of ${purpose}`}
                  value={byHand.priority ?? 1}
                  disabled={save.isPending || requestedBy.id === userId}
                  onChange={(event) => save.mutate({ id, ...byHand, priority: Number(event.target.value) })}
                  className="h-10 w-16 shrink-0 rounded-md border border-line-strong bg-surface px-2"
                >
                  {Array.from({ length: levels }, (_, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1}
                    </option>
                  ))}
                </select>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

interface SearchStepProps extends StepProps {
  order: AllotOrder;
  onOrder: (order: AllotOrder) => void;
  respectOrder: boolean;
  onRespectOrder: (respect: boolean) => void;
  error: Error | null;
  onSearch: () => void;
}

// Step 3: how to treat everyone else, and the search.
function SearchStep({ requests, order, onOrder, respectOrder, onRespectOrder, error, onSearch }: SearchStepProps) {
  const exact = useBookings("waiting").data?.length ?? 0;
  const settled = requests.filter(isSettled).length;
  const priority = requests.filter((request) => request.byHand.priority !== null).length - settled;
  const rest = requests.length - settled - priority;
  const parts = [
    { total: settled, label: "settled by hand" },
    { total: priority, label: "with a priority" },
    { total: rest, label: rest === 1 ? "other flexible request" : "other flexible requests" },
    { total: exact, label: exact === 1 ? "waiting request for an exact time" : "waiting requests for an exact time" },
  ].filter(({ total }) => total > 0);
  return (
    <>
      <Problem error={error} />
      <div className="space-y-4 p-4 text-sm">
        {parts.length === 0 ? (
          <p className="text-ink-soft">No requests are waiting.</p>
        ) : (
          <ol className="space-y-1">
            {parts.map(({ total, label }) => (
              <li key={label}>
                <span className="font-medium tabular-nums">{total}</span> {label}
              </li>
            ))}
          </ol>
        )}
        <label className="block max-w-sm font-medium">
          Order for everyone without a priority
          <select value={order} onChange={(event) => onOrder(event.target.value as AllotOrder)} className={`${field} font-normal`}>
            {orders.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={respectOrder} onChange={(event) => onRespectOrder(event.target.checked)} className="size-4 accent-tick" />
            Keep strictly to this order
          </label>
          <p className="mt-1 text-ink-soft">
            {respectOrder ? "Nobody loses out to help someone later in the order." : "Fits in as many requests as possible."} You see a draft first.
          </p>
        </div>
        <button type="button" disabled={parts.length === 0} onClick={onSearch} className={mainButton}>
          Find a plan
        </button>
      </div>
    </>
  );
}

function Problem({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="border-b border-line bg-danger-tint px-4 py-3 text-sm text-danger-ink">
      {error.message}
    </p>
  );
}

const isSetByHand = ({ byHand }: WaitingRequest) => (byHand.venueId ?? byHand.startsAt ?? byHand.minutes) !== null;
// With a room and a start there is nothing left to compete for.
const isSettled = ({ byHand }: WaitingRequest) => byHand.venueId !== null && byHand.startsAt !== null;

function describe({ byHand: { venueId, startsAt, minutes } }: WaitingRequest, venues: Venue[]) {
  return [
    venueId && (venues.find(({ id }) => id === venueId)?.name ?? "a room"),
    startsAt && `${formatTime(startsAt)}, ${formatDay(startsAt)}`,
    minutes && formatMinutes(minutes),
  ]
    .filter(Boolean)
    .join(" · ");
}
