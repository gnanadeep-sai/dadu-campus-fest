import { formatRupees, LIMITS, paymentNumber, type Sale } from "@fest/shared";
import { useState } from "react";
import { Dialog } from "../../components/Dialog";
import { mainButton, plainButton } from "../../components/styles";
import { TextBox } from "../../components/TextBox";
import { useSaleNote } from "../../lib/wallet";

// Shows a stall's own note about a payment, such as "Table 4", and lets it change. Saving it empty takes it away.
export function NoteDialog({ sale, onClose }: { sale: Sale; onClose: () => void }) {
  const [note, setNote] = useState(sale.ownNote ?? "");
  const save = useSaleNote(sale.id);
  return (
    <Dialog title={sale.ownNote ? "Note" : "Add a note"} onClose={onClose}>
      {(close, cancel) => (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate({ note }, { onSuccess: close });
          }}
        >
          <p className="mt-1 text-sm wrap-break-word text-ink-soft">
            {paymentNumber(sale.id)} · {sale.buyer} · {formatRupees(sale.amountPaise)}
          </p>
          <label className="mt-3 block text-sm font-medium">
            Note <span className="font-normal text-ink-soft">(only you see this)</span>
            <TextBox lines={5} autoFocus limit={LIMITS.saleNote} value={note} onText={setNote} />
          </label>
          {save.error && (
            <p role="alert" className="mt-2 text-sm text-danger-ink">
              {save.error.message}
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={cancel} className={plainButton}>
              Cancel
            </button>
            <button type="submit" disabled={save.isPending || note.trim() === (sale.ownNote ?? "")} className={mainButton}>
              {save.isPending ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
