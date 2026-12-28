import { Link } from "react-router";
import { Dialog } from "../../components/Dialog";
import { PassCode } from "../../components/PassCode";
import { Phones } from "../../components/Phones";
import { mainButton } from "../../components/styles";
import { usePasses } from "../../lib/passes";
import { formatPlace } from "../../lib/time";

// "saysWhere" is for opening it outside "My passes", where people would not know how to find it again.
export function PassDialog({ eventId, saysWhere, onClose }: { eventId: string; saysWhere?: boolean; onClose: () => void }) {
  const { data, isError } = usePasses(true);
  const pass = data?.find(({ event }) => event.id === eventId);
  return (
    <Dialog title={pass?.event.name ?? "Your pass"} onClose={onClose}>
      {(close) => (
        <>
          {pass ? (
            <>
              <p className="mt-1 mb-4 text-sm text-ink-soft">
                {formatPlace(pass.event)}
                {pass.event.phones.length > 0 && (
                  <span className="block">
                    Contact: <Phones phones={pass.event.phones} />
                  </span>
                )}
              </p>
              {pass.cancelled ? <p className="text-danger-ink">This event was cancelled.</p> : <PassCode {...pass} />}
              {saysWhere && (
                <p className="mt-4 text-center text-sm text-ink-soft">
                  You can find your passes under{" "}
                  <Link to="/events/passes" className="font-medium text-brand-ink hover:underline">
                    My passes
                  </Link>
                  .
                </p>
              )}
            </>
          ) : (
            <p role="status" className="mt-4">
              {isError ? "Could not load your pass. Check your connection." : "Loading…"}
            </p>
          )}
          <div className="mt-5 flex justify-end">
            <button type="button" onClick={close} className={mainButton}>
              Done
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
