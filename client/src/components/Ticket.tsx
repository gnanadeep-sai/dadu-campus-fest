import type { ReactNode } from "react";

// A pass that looks like a paper ticket: what it is for on a coloured top, and the QR below the line
// where it would be torn. The round holes at that line are really cut out (see index.css), so they
// show whatever is behind the ticket.
export function Ticket({ top, children }: { top: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="ticket-top rounded-t-2xl bg-brand px-6 py-4 text-white">{top}</div>
      <div className="ticket-bottom relative rounded-b-2xl bg-brand-tint px-6 pt-6 pb-5">
        <div aria-hidden="true" className="absolute inset-x-5 top-0 border-t-2 border-dashed border-accent" />
        {children}
      </div>
    </div>
  );
}
