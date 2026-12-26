import { VenuesPage } from "./pages/VenuesPage";

export function App() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <p className="mx-auto max-w-4xl px-4 py-4 text-lg font-semibold">Campus Fest</p>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-8">
        <VenuesPage />
      </main>
    </div>
  );
}
