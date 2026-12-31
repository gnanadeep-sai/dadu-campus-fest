import type { DemoRole } from "@fest/shared";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { type ReactNode, useEffect, useRef, useState } from "react";
import emblem from "../assets/bits-emblem.png";
import { Countdown } from "../components/Countdown";
import { MenuIcon, type menuIcons } from "../components/icons";
import { useDemoLogin, useDemoRoles, useLogin } from "../lib/auth";
import { useFestDates } from "../lib/fest";
import { useTheme } from "../lib/theme";

const clientId = import.meta.env.GOOGLE_CLIENT_ID;

// The first thing anyone sees: one big ticket, with the name on the stub and signing in beside it
// (below it on phones and tablets).
export function LoginPage() {
  const dates = useFestDates();
  return (
    <div className="lg:grid lg:min-h-[calc(100dvh-2.5rem)] lg:content-center">
      <div className="lg:grid lg:grid-cols-[2fr_3fr]">
        <div className="flex flex-col rounded-t-2xl bg-brand px-6 pt-8 pb-7 text-white max-lg:ticket-top sm:px-10 lg:rounded-tr-none lg:rounded-l-2xl lg:py-8 lg:ticket-left">
          <div className="mb-5 flex items-center gap-3">
            <img src={emblem} alt="" width={182} height={183} className="h-14 w-auto" />
            <p className="leading-tight">
              <span className="block text-xl">
                <span className="font-bold">BITS</span> Pilani
              </span>
              <span className="block text-sm text-white/90">Hyderabad Campus</span>
            </p>
          </div>
          <h1 className="text-5xl leading-none font-extrabold tracking-tight sm:text-6xl lg:text-7xl">
            Campus <span className="lg:block">Fest</span>
          </h1>
          <p className="mt-3 text-white/90 lg:mt-5 lg:text-lg">Events, passes and food stalls, all in one place.</p>
          {dates.data && (
            <div className="mt-6 lg:mt-8">
              <Countdown {...dates.data} />
            </div>
          )}
          <div className="pt-7 lg:mt-auto max-lg:hidden">
            <div aria-hidden="true" className="barcode h-10" />
          </div>
        </div>
        <div className="relative flex flex-col justify-center rounded-b-2xl bg-brand-tint px-6 py-8 max-lg:ticket-bottom sm:px-10 lg:min-h-120 lg:rounded-bl-none lg:rounded-r-2xl lg:ticket-right">
          <div
            aria-hidden="true"
            className="absolute border-dashed border-brand max-lg:inset-x-5 max-lg:top-0 max-lg:border-t-2 lg:inset-y-5 lg:left-0 lg:border-l-2"
          />
          <SignIn />
        </div>
      </div>
    </div>
  );
}

// Also used on its own, below a shared event.
export function SignIn() {
  const login = useLogin();
  const demoLogin = useDemoLogin();

  if (login.isPending || demoLogin.isPending) return <p role="status">Signing you in…</p>;

  return (
    <section>
      <h2 className="text-xl font-bold">Sign in</h2>
      <p className="mt-1 mb-4 text-ink-soft">Use your BITS email, or the email the fest team added.</p>
      <GoogleButton onSignIn={(credential) => login.mutate(credential)} error={login.error?.message} />
      <DemoAccounts onChoose={(role) => demoLogin.mutate(role)} error={demoLogin.error?.message} />
    </section>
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

const demoDetails: Record<DemoRole, { label: string; icon: keyof typeof menuIcons }> = {
  student: { label: "Student", icon: "person" },
  attendee: { label: "Attendee", icon: "pass" },
  club: { label: "Club", icon: "calendar" },
  vendor: { label: "Vendor", icon: "sales" },
  security: { label: "Security", icon: "gate" },
  coordinator: { label: "Coordinator", icon: "tick" },
  admin: { label: "Admin", icon: "list" },
};

// Shown only when the server has demo login switched on.
function DemoAccounts({ onChoose, error }: { onChoose: (role: DemoRole) => void; error: string | undefined }) {
  const demoRoles = useDemoRoles();
  if (!demoRoles.data?.length) return null;

  return (
    <div className="mt-6 border-t border-line-strong pt-5">
      <h3 className="font-semibold">Or try a demo account</h3>
      <p className="text-sm text-ink-soft">No sign-up needed. Everyone shares these accounts, and their data is made up.</p>
      <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {demoRoles.data.map((role) => (
          <li key={role}>
            <button
              type="button"
              onClick={() => onChoose(role)}
              className="flex w-full items-center gap-2.5 rounded-xl border border-line-strong bg-surface p-2.5 text-left font-medium max-sm:gap-2 max-sm:p-2 max-sm:text-sm hover:border-brand-ink hover:bg-subtle"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-tint text-brand-ink max-sm:size-7 max-[23rem]:hidden">
                <MenuIcon name={demoDetails[role].icon} />
              </span>
              <span className="min-w-0">{demoDetails[role].label}</span>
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
