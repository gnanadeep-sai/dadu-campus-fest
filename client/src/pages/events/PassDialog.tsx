import { Dialog } from "../../components/Dialog";
import { PassCode } from "../../components/PassCode";
import { Phones } from "../../components/Phones";
import { mainButton } from "../../components/styles";
import { usePasses } from "../../lib/passes";
import { formatPlace } from "../../lib/time";

export function PassDialog({ eventId, onClose }: { eventId: string; onClose: () => void }) {
  const { data, isError } = usePasses({ often: true });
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
