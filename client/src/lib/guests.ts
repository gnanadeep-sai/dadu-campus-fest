import {
  emailResultSchema,
  type GuestDetails,
  guestListSchema,
  guestPassSchema,
  type GuestRequest,
} from "@fest/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiDelete, apiGet, apiPatch, apiPost } from "./api";

const GUESTS = ["guests"];

// The club sees its guests on the page of the event, so that is refreshed too.
function useRefreshGuests() {
  const queryClient = useQueryClient();
  return () => Promise.all([GUESTS, ["events"], ["dashboard"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

export function useAddGuest(eventId: string) {
  return useMutation({
    mutationFn: (guest: GuestDetails) => apiPost(`/events/${eventId}/guests`, guest, z.null()),
    onSettled: useRefreshGuests(),
  });
}

export function useChangeGuest(eventId: string) {
  return useMutation({
    mutationFn: ({ id, guest }: { id: string; guest: GuestDetails }) => apiPatch(`/events/${eventId}/guests/${id}`, guest, z.null()),
    onSettled: useRefreshGuests(),
  });
}

export function useRemoveGuest(eventId: string) {
  return useMutation({
    mutationFn: (guestId: string) => apiDelete(`/events/${eventId}/guests/${guestId}`),
    onSettled: useRefreshGuests(),
  });
}

export function useGuests(list: "waiting" | "decided", page: number) {
  return useQuery({
    queryKey: [...GUESTS, list, page],
    queryFn: () => apiGet(`/guests/${list}?page=${page}`, guestListSchema),
    placeholderData: keepPreviousData,
    refetchInterval: 15_000,
  });
}

export function useApproveGuest() {
  return useMutation({
    mutationFn: ({ id, askedAt }: GuestRequest) => apiPost(`/guests/${id}/approve`, { askedAt }, emailResultSchema),
    onSettled: useRefreshGuests(),
  });
}

export function useRejectGuest() {
  return useMutation({
    mutationFn: ({ guest: { id, askedAt }, reason }: { guest: GuestRequest; reason: string }) => apiPost(`/guests/${id}/reject`, { askedAt, reason }, z.null()),
    onSettled: useRefreshGuests(),
  });
}

export function useRevokeGuest() {
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => apiPost(`/guests/${id}/revoke`, { reason }, z.null()),
    onSettled: useRefreshGuests(),
  });
}

export function useSendPass() {
  return useMutation({
    mutationFn: ({ id }: GuestRequest) => apiPost(`/guests/${id}/email`, {}, emailResultSchema),
    onSettled: useRefreshGuests(),
  });
}

// The code comes after a #, a part of the address that browsers never send to a server.
export const guestLink = (code: string) => `${window.location.origin}/guest#${code}`;

export function useGuestPass(code: string) {
  return useQuery({
    queryKey: ["guest-pass", code],
    queryFn: () => apiPost("/guest-pass/open", { code }, guestPassSchema),
    retry: false,
    // Watch for the moment it is scanned.
    refetchInterval: ({ state }) => (state.data && !state.data.arrivedAt ? 5_000 : false),
  });
}
