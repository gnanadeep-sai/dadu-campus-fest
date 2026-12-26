import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { useState } from "react";
import { useLogin } from "../lib/auth";
import { useTheme } from "../lib/theme";

const clientId = import.meta.env.GOOGLE_CLIENT_ID;

export function LoginPage() {
  const [googleFailed, setGoogleFailed] = useState(false);
  const login = useLogin();
  const { theme } = useTheme();

  if (!clientId) return <p role="alert">Google login is not set up: GOOGLE_CLIENT_ID is missing.</p>;
  if (login.isPending) return <p role="status">Signing you in…</p>;

  return (
    <section>
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <p className="mt-2 mb-4 text-ink-soft">Use your BITS email, or the email the fest team added.</p>
      <GoogleOAuthProvider clientId={clientId}>
        {/* Google draws this button in its own light frame, so do not let it turn dark around the edges */}
        <div className="max-w-xs [color-scheme:light]">
          <GoogleLogin
            key={theme} // draw it again when the theme changes
            theme={theme === "dark" ? "filled_black" : "outline"}
            onSuccess={({ credential }) => {
              setGoogleFailed(!credential);
              if (credential) login.mutate(credential);
            }}
            onError={() => setGoogleFailed(true)}
          />
        </div>
      </GoogleOAuthProvider>
      {(googleFailed || login.isError) && (
        <p role="alert" className="mt-3 text-danger-ink">
          {login.error?.message ?? "Google sign-in did not work. Please try again"}.
        </p>
      )}
    </section>
  );
}
