import {
  addMemberResultSchema,
  type EventDetails,
  eventPageSchema,
  ownEventSchema,
  publicEventSchema,
  scheduleSchema,
  withoutRoomSchema,
} from "@fest/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiDelete, apiGet, apiPatch, apiPost } from "./api";
import { BOOKINGS, HALF_A_MINUTE } from "./bookings";

const EVENTS = ["events"];

export function useSchedule() {
  return useQuery({
    queryKey: [...EVENTS, "schedule"],
    queryFn: () => apiGet("/events", scheduleSchema),
    refetchInterval: HALF_A_MINUTE,
  });
}

// Works without signing in. The person is part of the key, because signing in shows more.
export function usePublicEvent(id: string, userId: string | undefined) {
  return useQuery({
    queryKey: [...EVENTS, "public", id, userId ?? null],
    queryFn: () => apiGet(`/public-events/${encodeURIComponent(id)}`, publicEventSchema),
    refetchInterval: HALF_A_MINUTE,
  });
}

export function useOwnEvents() {
  return useQuery({
    queryKey: [...EVENTS, "mine"],
    queryFn: () => apiGet("/events/mine", z.array(ownEventSchema)),
    refetchInterval: HALF_A_MINUTE,
  });
}

export function useEvent(id: string) {
  return useQuery({
    queryKey: [...EVENTS, id],
    queryFn: () => apiGet(`/events/${id}`, eventPageSchema),
    refetchInterval: HALF_A_MINUTE,
  });
}

// An event is tied to its room, its passes and the money for them, so all of those are refreshed.
function useRefreshEvents() {
  const queryClient = useQueryClient();
  return () => Promise.all([EVENTS, BOOKINGS, ["passes"], ["wallet"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

export function useAddEvent() {
  return useMutation({
    mutationFn: (event: EventDetails) => apiPost("/events", event, z.object({ id: z.uuid() })),
    onSettled: useRefreshEvents(),
  });
}

export function useChangeEvent(id: string) {
  return useMutation({
    mutationFn: (event: EventDetails) => apiPatch(`/events/${id}`, event, z.null()),
    onSettled: useRefreshEvents(),
  });
}

// Stops people from getting passes, or lets them again.
export function useSetPassesOpen(id: string) {
  return useMutation({
    mutationFn: (open: boolean) => apiPost(`/events/${id}/passes-open`, { open }, z.null()),
    onSettled: useRefreshEvents(),
  });
}

export function useCancelEvent(id: string) {
  return useMutation({
    mutationFn: () => apiPost(`/events/${id}/cancel`, {}, z.null()),
    onSettled: useRefreshEvents(),
  });
}

// "people" get into a private event, "helpers" may scan at its gate.
export type EventList = "people" | "helpers";

export function useAddByEmail(eventId: string, list: EventList) {
  return useMutation({
    mutationFn: (emails: string[]) => apiPost(`/events/${eventId}/${list}`, { emails }, z.array(addMemberResultSchema)),
    onSettled: useRefreshEvents(),
  });
}

export function useRemoveFrom(eventId: string, list: EventList) {
  return useMutation({
    mutationFn: (id: string) => apiDelete(`/events/${eventId}/${list}/${id}`),
    onSettled: useRefreshEvents(),
  });
}

// For coordinators and admins: people have passes, but there is no room yet.
export function useWithoutRoom(enabled: boolean) {
  return useQuery({
    queryKey: [...EVENTS, "without-room"],
    queryFn: () => apiGet("/events/without-room", z.array(withoutRoomSchema)),
    refetchInterval: HALF_A_MINUTE,
    enabled,
  });
}
