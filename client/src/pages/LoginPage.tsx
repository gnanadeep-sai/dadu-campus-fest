import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { useState } from "react";
import { useLogin } from "../lib/auth";

const clientId = import.meta.env.GOOGLE_CLIENT_ID;

export function LoginPage() {
  const [googleFailed, setGoogleFailed] = useState(false);
  const login = useLogin();

  if (!clientId) return <p role="alert">Google login is not set up: GOOGLE_CLIENT_ID is missing.</p>;
  if (login.isPending) return <p role="status">Signing you in…</p>;

  return (
    <section>
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <p className="mt-2 mb-4 text-slate-600">Use your BITS email, or the email the fest team added.</p>
      <GoogleOAuthProvider clientId={clientId}>
        <div className="max-w-xs">
          <GoogleLogin
            onSuccess={({ credential }) => {
              setGoogleFailed(!credential);
              if (credential) login.mutate(credential);
            }}
            onError={() => setGoogleFailed(true)}
          />
        </div>
      </GoogleOAuthProvider>
      {(googleFailed || login.isError) && (
        <p role="alert" className="mt-3 text-red-700">
          {login.error?.message ?? "Google sign-in did not work. Please try again"}.
        </p>
      )}
    </section>
  );
}
