import { venueSchema, type Venue } from "@fest/shared";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiGet } from "../lib/api";

export function VenuesPage() {
  const venues = useQuery({
    queryKey: ["venues"],
    queryFn: () => apiGet("/venues", z.array(venueSchema)),
  });

  if (venues.isPending) return <p role="status">Loading venues…</p>;
  if (venues.isError) {
    return (
      <div role="alert">
        <p>Could not load venues.</p>
        <button
          type="button"
          onClick={() => venues.refetch()}
          className="mt-3 rounded-md bg-slate-900 px-4 py-2 text-white"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <section>
      <h1 className="text-2xl font-semibold">Venues</h1>
      {venues.data.length === 0 ? (
        <p className="mt-4">No venues have been added yet.</p>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {venues.data.map((venue) => (
            <VenueCard key={venue.id} venue={venue} />
          ))}
        </ul>
      )}
    </section>
  );
}

function VenueCard({ venue }: { venue: Venue }) {
  return (
    <li className="rounded-lg border border-slate-200 bg-white p-4">
      <h2 className="font-medium">{venue.name}</h2>
      <p className="mt-2 text-sm">Holds {venue.capacity.toLocaleString("en-IN")} people</p>
    </li>
  );
}
