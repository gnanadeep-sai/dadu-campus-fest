import { MAX_VENUES_CSV, type NewVenue, savedVenueSchema, TOO_MANY_VENUES, venueResultSchema } from "@fest/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiPatch, apiPost } from "./api";

// Bookings show the names of their rooms, so everything is loaded again.
function useRefreshVenues() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries();
}

export function useAddVenue() {
  return useMutation({
    mutationFn: (venue: NewVenue) => apiPost("/venues", venue, z.object({ id: z.uuid() })),
    onSettled: useRefreshVenues(),
  });
}

export function useChangeVenue(id: string) {
  return useMutation({
    mutationFn: (venue: NewVenue) => apiPatch(`/venues/${id}`, venue, savedVenueSchema),
    onSettled: useRefreshVenues(),
  });
}

export function useImportVenues() {
  return useMutation({
    mutationFn: async (file: File) => {
      if (file.size > MAX_VENUES_CSV) throw new Error(`This file is too large. ${TOO_MANY_VENUES}`);
      return apiPost("/venues/import", { csv: await file.text() }, z.array(venueResultSchema));
    },
    onSettled: useRefreshVenues(),
  });
}
