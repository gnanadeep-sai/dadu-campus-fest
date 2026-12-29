import { announcementsSchema, type NewAnnouncement } from "@fest/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiDelete, apiGet, apiPost } from "./api";

const ANNOUNCEMENTS = ["announcements"];

// All that this person gets, or only those of one event.
export function useAnnouncements(eventId?: string) {
  return useQuery({
    queryKey: [...ANNOUNCEMENTS, eventId ?? "all"],
    queryFn: () => apiGet(eventId ? `/announcements?event=${eventId}` : "/announcements", announcementsSchema),
    refetchInterval: 15_000,
  });
}

export function usePostAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (announcement: NewAnnouncement) => apiPost("/announcements", announcement, z.object({ id: z.uuid() })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ANNOUNCEMENTS }),
  });
}

export function useRemoveAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiDelete(`/announcements/${id}`),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ANNOUNCEMENTS }),
  });
}
