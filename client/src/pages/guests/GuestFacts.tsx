import type { Guest } from "@fest/shared";
import type { ReactNode } from "react";

// What the club wrote about a guest, for the club itself and for admins. On a computer these are two
// columns of the row. The children go under the second.
export function GuestFacts({ guest: { reason, workLink, requirements, email }, children }: { guest: Guest; children?: ReactNode }) {
  return (
    <div className="mt-1 space-y-1 xl:contents">
      <div className="min-w-0 space-y-1">
        <p className="whitespace-pre-line wrap-break-word">{reason}</p>
        {requirements && (
          <p className="whitespace-pre-line text-ink-soft wrap-break-word">
            <span className="font-medium">Needs:</span> {requirements}
          </p>
        )}
      </div>
      <div className="min-w-0">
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
        {children}
      </div>
    </div>
  );
}
