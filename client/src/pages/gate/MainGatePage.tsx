import { type CurrentUser, type Direction, ENTRY_NOT_SCANNED, NOT_ALLOWED } from "@fest/shared";
import { Link, Navigate, useParams } from "react-router";
import { ArrowIcon } from "../../components/icons";
import { fittedPage, pageTitle, toolbarButton } from "../../components/styles";
import { gateHome, useGateScan } from "../../lib/main-gate";
import { Scanner } from "./Scanner";
import { WhereTo } from "./WhereTo";

// The same colours on the sign and while scanning, so nobody scans the wrong way for long.
const signs = {
  in: { label: "Entry", look: "bg-brand text-white hover:bg-brand-hover", arrow: "M4 12h13m-5-5 5 5-5 5M20 4v16" },
  out: { label: "Exit", look: "bg-ink text-page hover:opacity-90", arrow: "M7 12h13m-5-5 5 5-5 5M4 4v16" },
} as const;
const isDirection = (text: string): text is Direction => text in signs;

// First which way people are going, then scanning them one after another.
export function MainGatePage({ user }: { user: CurrentUser }) {
  const { direction } = useParams();
  if (direction) return isDirection(direction) ? <Scan direction={direction} home={gateHome(user)} /> : <Navigate to={gateHome(user)} replace />;
  return (
    <section data-own-scroll className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Main gate</h1>
        {user.permissions.canSeeGateHistory && (
          <Link to="/main-gate/history" className={`${toolbarButton} flex items-center`}>
            History
          </Link>
        )}
      </div>
      <div className="grid min-h-0 gap-4 md:flex-1 md:grid-cols-2">
        {(["in", "out"] as const).map((way) => (
          <Link key={way} to={`/main-gate/${way}`} className={`flex min-h-[34dvh] flex-col items-center justify-center gap-4 rounded-2xl text-5xl font-bold ${signs[way].look}`}>
            <SignArrow way={way} />
            {signs[way].label}
          </Link>
        ))}
      </div>
    </section>
  );
}

function SignArrow({ way }: { way: Direction }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-20 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round">
      <path d={signs[way].arrow} />
    </svg>
  );
}

function Scan({ direction, home }: { direction: Direction; home: string }) {
  const scan = useGateScan();
  const { label, look } = signs[direction];
  // Guests are not scanned out, but they may leave, so that must not say "NOT ALLOWED".
  const isRefused = direction === "in" || scan.error?.message === NOT_ALLOWED || scan.error?.message === ENTRY_NOT_SCANNED;
  return (
    <section className="mx-auto max-w-md">
      <Link to={home} className={`${toolbarButton} mb-3 flex w-fit items-center gap-2 pr-4 text-base`}>
        <ArrowIcon direction="left" />
        Back
      </Link>
      <h1 className={`mb-3 rounded-xl py-2 text-center text-2xl font-bold ${look} pointer-events-none`}>{label}</h1>
      <Scanner
        size=""
        refusal={isRefused ? NOT_ALLOWED : "Not scanned out"}
        waitingText="Point the camera at their QR."
        isPending={scan.isPending}
        error={scan.error}
        letIn={
          scan.data && (
            <>
              <p className="text-5xl font-bold">OK</p>
              <p className="mt-2 text-lg font-medium wrap-break-word">{scan.data.name}</p>
              {scan.data.guest && <WhereTo guest={scan.data.guest} />}
            </>
          )
        }
        onSeen={scan.reset}
        onCode={(code, onDone) => scan.mutate({ code, direction }, { onSuccess: onDone })}
      />
    </section>
  );
}
