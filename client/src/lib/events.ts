import {
  addMemberResultSchema,
  type AnswerInvitation,
  type EventDetails,
  eventPageSchema,
  type GuestDetails,
  invitationSchema,
  inviteCodeSchema,
  ownEventSchema,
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

export function useAddGuest(eventId: string) {
  return useMutation({
    mutationFn: (guest: GuestDetails) => apiPost(`/events/${eventId}/guests`, guest, inviteCodeSchema),
    onSettled: useRefreshEvents(),
  });
}

export function useChangeGuest(eventId: string) {
  return useMutation({
    mutationFn: ({ id, guest }: { id: string; guest: GuestDetails }) => apiPatch(`/events/${eventId}/guests/${id}`, guest, z.null()),
    onSettled: useRefreshEvents(),
  });
}

export function useNewLink(eventId: string) {
  return useMutation({
    mutationFn: (guestId: string) => apiPost(`/events/${eventId}/guests/${guestId}/link`, {}, inviteCodeSchema),
  });
}

export function useRemoveGuest(eventId: string) {
  return useMutation({
    mutationFn: (guestId: string) => apiDelete(`/events/${eventId}/guests/${guestId}`),
    onSettled: useRefreshEvents(),
  });
}

// The code comes after a #, a part of the address that browsers never send to a server.
export const invitationLink = (code: string) => `${window.location.origin}/invite#${code}`;

export function useInvitation(code: string) {
  return useQuery({
    queryKey: ["invitation", code],
    queryFn: () => apiPost("/invitations/open", { code }, invitationSchema),
    retry: false,
    // Once they have a pass, watch for the moment it is scanned.
    refetchInterval: ({ state }) => (state.data?.pass && !state.data.pass.checkedInAt ? 5_000 : false),
  });
}

export function useAnswerInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (answer: AnswerInvitation) => apiPost("/invitations/answer", answer, z.null()),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["invitation"] }),
  });
}
