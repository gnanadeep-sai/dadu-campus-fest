import type { Guest } from "@fest/shared";

// What the club wrote about a guest, for the club itself and for admins.
export function GuestFacts({ guest: { reason, workLink, requirements, email } }: { guest: Guest }) {
  return (
    <div className="mt-1 space-y-1">
      <p className="whitespace-pre-line wrap-break-word">{reason}</p>
      {requirements && (
        <p className="whitespace-pre-line text-ink-soft wrap-break-word">
          <span className="font-medium">Needs:</span> {requirements}
        </p>
      )}
      <p className="text-ink-soft wrap-anywhere">
        {email}
        {workLink && (
          <>
            {" · "}
            <a href={workLink} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-ink hover:underline">
              {workLink.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
            </a>
          </>
        )}
      </p>
    </div>
  );
}
