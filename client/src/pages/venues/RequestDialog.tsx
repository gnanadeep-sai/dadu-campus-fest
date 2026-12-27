import type { BookingWindow, Venue } from "@fest/shared";
import { Dialog } from "../../components/Dialog";
import { RequestForm } from "./RequestForm";

interface RequestDialogProps {
  venues: Venue[];
  wanted: { venueId: string; startsAt: string } | null; // the free time they clicked on
  startsAt: Date; // a suggestion, which can be changed in the form
  times: BookingWindow;
  onClose: () => void;
  onSent: () => void;
}

export function RequestDialog({ onClose, onSent, ...form }: RequestDialogProps) {
  return (
    <Dialog title="Request a room" wide onClose={onClose}>
      {(close) => (
        <>
          <p className="mt-1 text-sm text-ink-soft">Say what works for you, and a coordinator finds you a room and a time.</p>
          <RequestForm
            {...form}
            close={close}
            onSent={() => {
              onSent();
              close();
            }}
          />
        </>
      )}
    </Dialog>
  );
}
