import type { DemoRole } from "@fest/shared";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { MenuIcon, type menuIcons } from "../components/icons";
import { useDemoLogin, useDemoRoles, useLogin } from "../lib/auth";
import { useTheme } from "../lib/theme";

const clientId = import.meta.env.GOOGLE_CLIENT_ID;

// "short" is for below something else, where the welcome at the top would be too much.
export function LoginPage({ short }: { short?: boolean }) {
  const login = useLogin();
  const demoLogin = useDemoLogin();

  if (login.isPending || demoLogin.isPending) return <p role="status">Signing you in…</p>;

  return (
    <section>
      {!short && <Welcome />}
      <h2 className="text-xl font-bold">Sign in</h2>
      <p className="mt-1 mb-4 text-ink-soft">Use your BITS email, or the email the fest team added.</p>
      <GoogleButton onSignIn={(credential) => login.mutate(credential)} error={login.error?.message} />
      <DemoAccounts onChoose={(role) => demoLogin.mutate(role)} error={demoLogin.error?.message} />
    </section>
  );
}

// The first thing anyone sees. The shapes on the right are only decoration.
function Welcome() {
  return (
    <div className="relative mb-8 overflow-hidden rounded-2xl bg-brand px-6 py-8 text-white sm:px-10 sm:py-12">
      <div aria-hidden="true" className="absolute -right-16 -bottom-24 size-56 rounded-full bg-white/15 max-sm:-right-24 max-sm:-bottom-36" />
      <div aria-hidden="true" className="absolute -top-14 right-28 size-32 rounded-full border-16 border-white/15 max-sm:hidden" />
      <h1 className="relative text-3xl font-bold sm:text-4xl">Campus Fest</h1>
      <p className="relative mt-2 max-w-md text-white/90 max-sm:pr-20">Events, passes and food stalls, all in one place.</p>
    </div>
  );
}

function GoogleButton({ onSignIn, error }: { onSignIn: (credential: string) => void; error: string | undefined }) {
  const [googleFailed, setGoogleFailed] = useState(false);
  const { theme } = useTheme();

  if (!clientId) return <p role="alert">Google sign-in is not set up: GOOGLE_CLIENT_ID is missing.</p>;

  return (
    <>
      <GoogleOAuthProvider clientId={clientId}>
        {/* The key draws it again when the theme changes */}
        <ShownWhenReady key={theme}>
          <GoogleLogin
            theme={theme === "dark" ? "filled_black" : "outline"}
            onSuccess={({ credential }) => {
              setGoogleFailed(!credential);
              if (credential) onSignIn(credential);
            }}
            onError={() => setGoogleFailed(true)}
          />
        </ShownWhenReady>
      </GoogleOAuthProvider>
      {(googleFailed || error) && (
        <p role="alert" className="mt-3 text-danger-ink">
          {error ?? "Google sign-in did not work. Please try again."}
        </p>
      )}
    </>
  );
}

const LONGEST_WAIT_MS = 4_000;

// Google first draws a wider stand-in, and replaces it with the real button in a frame a moment
// later. The space stays empty until then, so the button never changes in front of someone.
function ShownWhenReady({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (!box.current) return;
    const { current } = box;
    const show = () => setIsReady(true);
    const watcher = new MutationObserver(() => {
      const frame = current.querySelector("iframe");
      if (frame && frame.offsetHeight > 0 && !current.querySelector("[role=button]")) show();
    });
    watcher.observe(current, { childList: true, subtree: true, attributes: true });
    const timer = setTimeout(show, LONGEST_WAIT_MS); // in case Google changes how it does this
    return () => {
      watcher.disconnect();
      clearTimeout(timer);
    };
  }, []);

  // Google draws the button in its own light frame, so do not let it turn dark around the edges
  return (
    <div ref={box} className={`h-11 max-w-xs transition-opacity duration-150 [color-scheme:light] ${isReady ? "" : "opacity-0"}`}>
      {children}
    </div>
  );
}

const demoDetails: Record<DemoRole, { label: string; does: string; icon: keyof typeof menuIcons }> = {
  student: { label: "Student", does: "Gets passes and buys coupons", icon: "person" },
  attendee: { label: "Attendee", does: "Visits from outside campus", icon: "pass" },
  club: { label: "Club", does: "Books rooms and runs events", icon: "calendar" },
  vendor: { label: "Vendor", does: "Takes payments at a stall", icon: "sales" },
  security: { label: "Security", does: "Scans people at the main gate", icon: "gate" },
  coordinator: { label: "Coordinator", does: "Approves room bookings", icon: "tick" },
  admin: { label: "Admin", does: "Manages people and roles", icon: "list" },
};

// Shown only when the server has demo login switched on.
function DemoAccounts({ onChoose, error }: { onChoose: (role: DemoRole) => void; error: string | undefined }) {
  const demoRoles = useDemoRoles();
  if (!demoRoles.data?.length) return null;

  return (
    <div className="mt-8 border-t border-line pt-6">
      <h3 className="font-semibold">Or try a demo account</h3>
      <p className="text-sm text-ink-soft">No sign-up needed. Everyone shares these accounts, and their data is made up.</p>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {demoRoles.data.map((role) => (
          <li key={role}>
            <button
              type="button"
              onClick={() => onChoose(role)}
              className="flex h-full w-full items-start gap-3 rounded-xl border border-line-strong bg-surface p-3 text-left max-sm:flex-col max-sm:gap-2 hover:border-brand-ink hover:bg-subtle"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-tint text-brand-ink">
                <MenuIcon name={demoDetails[role].icon} />
              </span>
              <span className="min-w-0">
                <span className="block font-medium">{demoDetails[role].label}</span>
                <span className="mt-0.5 block text-sm text-ink-soft">{demoDetails[role].does}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="mt-3 text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}
