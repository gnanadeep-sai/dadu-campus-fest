import { GATE_QR_PREFIX } from "@fest/shared";
import type { ReactNode } from "react";
import { useLocation } from "react-router";
import { Loading } from "../../components/Loading";
import { PassCode } from "../../components/PassCode";
import { Phones } from "../../components/Phones";
import { Ticket } from "../../components/Ticket";
import { isNotFound } from "../../lib/api";
import { useGuestPass } from "../../lib/guests";

// What a guest sees after opening the link from their email. They need no account.
export function GuestPassPage() {
  const code = useLocation().hash.slice(1);
  const { data: pass, isError, error, refetch } = useGuestPass(code);

  if (!pass) {
    if (!isNotFound(error)) return <Loading what="your pass" failed={isError} onRetry={refetch} wholePage />;
    return (
      <div role="alert">
        <h1 className="text-xl font-bold">Pass not found</h1>
        <p className="mt-2 text-ink-soft">{error?.message}</p>
      </div>
    );
  }
  return (
    <article className="mx-auto max-w-md rounded-xl border border-line-strong bg-surface p-5 sm:p-8">
      <Ticket
        top={
          <>
            <p className="text-white/85 wrap-break-word">{pass.name}, your pass for</p>
            <h1 className="mt-1 text-2xl font-bold wrap-break-word">{pass.event}</h1>
          </>
        }
      >
        {pass.cancelled ? (
          <p className="text-center font-medium text-danger-ink">This event was cancelled.</p>
        ) : pass.revoked ? (
          <p className="text-center font-medium text-danger-ink">This pass was revoked. Ask the club that invited you.</p>
        ) : (
          <PassCode code={pass.code} checkedInAt={pass.arrivedAt} prefix={GATE_QR_PREFIX} about="Show this at the main gate. It lets you in, once." />
        )}
      </Ticket>
      <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <Fact label="Club">{pass.club}</Fact>
        {pass.phones.length > 0 && (
          <Fact label="Contact">
            <Phones phones={pass.phones} />
          </Fact>
        )}
        <Fact label="Room">{pass.room ?? "To be announced"}</Fact>
      </dl>
    </article>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-ink-soft">{label}</dt>
      <dd className="min-w-0 font-medium wrap-break-word">{children}</dd>
    </>
  );
}
