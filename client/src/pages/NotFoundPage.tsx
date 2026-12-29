import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";

const REDIRECT_MS = 4_000;

// For an address that does not exist, or that this person may not open. It does not say which of the
// two, so nobody can find out what exists.
export function NotFoundPage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    // "replace" takes the wrong address out of the history, so Back does not return to it.
    const timer = setTimeout(() => navigate("/", { replace: true }), REDIRECT_MS);
    return () => clearTimeout(timer);
  }, [navigate, pathname]);
  return (
    <div role="alert" className="flex flex-col items-center py-20 text-center">
      <span aria-hidden className="mb-6 size-10 animate-spin rounded-full border-4 border-brand-tint border-t-tick" />
      <p className="text-lg font-semibold">This page does not exist, or you do not have access to it.</p>
      <p className="mt-1 text-ink-soft">Redirecting to the home page…</p>
    </div>
  );
}
