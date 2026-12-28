import { formatRupees, type Pass } from "@fest/shared";
import { useState } from "react";
import { useConfirm } from "../../components/ConfirmDialog";
import { DeleteIcon } from "../../components/icons";
import { Phones } from "../../components/Phones";
import { deleteButton, mainButton, toolbarButton } from "../../components/styles";
import { usePasses, useReturnPass } from "../../lib/passes";
import { formatPlace } from "../../lib/time";
import { Badge } from "../bookings/Badge";
import { PassDialog } from "./PassDialog";

export function MyPasses() {
  const { data, isError, refetch } = usePasses();
  const giveBack = useReturnPass();
  const confirm = useConfirm();
  const [shown, setShown] = useState<string | null>(null);

  async function askGiveBack(pass: Pass) {
    const question = {
      title: `Remove your pass for ${pass.event.name}?`,
      details: [pass.event.visibility === "private" ? "Only the club can add you again." : "You can get a new one until the event ends."],
      action: "Remove",
      danger: true,
    };
    if (await confirm(question)) giveBack.mutate(pass.id);
  }

  if (!data) {
    return isError ? (
      <div role="alert" className="p-4">
        <p>Could not load your passes.</p>
        <button type="button" onClick={() => refetch()} className={`${mainButton} mt-3`}>
          Try again
        </button>
      </div>
    ) : (
      <p role="status" className="p-4">
        Loading…
      </p>
    );
  }
  if (data.length === 0) return <p className="p-4 text-ink-soft">No passes yet. Pick an event in the schedule to get one.</p>;
  return (
    <>
      {giveBack.isError && (
        <p role="alert" className="border-b border-line bg-danger-tint px-4 py-3 text-sm text-danger-ink">
          {giveBack.error.message}
        </p>
      )}
      <ul className="divide-y divide-line">
        {data.map((pass) => {
          const over = pass.event.endsAt !== null && Date.parse(pass.event.endsAt) <= Date.now();
          return (
            <li key={pass.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
              <div className="min-w-0">
                <h2 className="text-base font-semibold wrap-break-word">{pass.event.name}</h2>
                <p className="text-ink-soft">{pass.cancelled ? pass.event.organiser : formatPlace(pass.event)}</p>
                {pass.paidPaise > 0 && (
                  <p className="text-ink-soft">
                    {pass.cancelled ? (
                      `${formatRupees(pass.paidPaise)} is back in your wallet`
                    ) : (
                      <>
                        Paid {formatRupees(pass.paidPaise)}
                        {!pass.checkedInAt && !over && (
                          <>
                            . For a refund, ask {pass.event.organiser}: <Phones phones={pass.event.phones} />
                          </>
                        )}
                      </>
                    )}
                  </p>
                )}
              </div>
              {pass.checkedInAt ? (
                <Badge look="good" label="Used" />
              ) : pass.cancelled ? (
                <Badge look="bad" label="Cancelled" />
              ) : over ? (
                <Badge look="quiet" label="Over" />
              ) : (
                <div className="flex shrink-0 items-center gap-2">
                  <button type="button" onClick={() => setShown(pass.event.id)} className={toolbarButton}>
                    Show pass
                  </button>
                  {pass.paidPaise === 0 && (
                    <button type="button" aria-label={`Remove the pass for ${pass.event.name}`} disabled={giveBack.isPending} onClick={() => askGiveBack(pass)} className={deleteButton}>
                      <DeleteIcon />
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {shown && <PassDialog eventId={shown} onClose={() => setShown(null)} />}
    </>
  );
}
