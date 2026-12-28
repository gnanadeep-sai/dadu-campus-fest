import {
  blockResultSchema,
  bookingRulesSchema,
  bookingSchema,
  bookingSettingsSchema,
  type BookingWindow,
  calendarBookingSchema,
  type ChangeBookingSettings,
  type NewBlock,
  type NewBooking,
  savedWindowSchema,
  venueSchema,
} from "@fest/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiDelete, apiGet, apiPatch, apiPost } from "./api";

// Every booking list is saved under a key starting with "bookings", so one change refreshes them all.
export const BOOKINGS = ["bookings"];
export const HALF_A_MINUTE = 30_000; // how often open lists look for changes other people made

export type BookingList = "mine" | "waiting" | "decided";

export function useVenues() {
  return useQuery({ queryKey: ["venues"], queryFn: () => apiGet("/venues", z.array(venueSchema)) });
}

export function useCalendar() {
  return useQuery({
    queryKey: [...BOOKINGS, "calendar"],
    queryFn: () => apiGet("/bookings/calendar", z.array(calendarBookingSchema)),
    refetchInterval: HALF_A_MINUTE,
  });
}

// When and how rooms can be booked, for the whole fest.
export function useBookingWindow() {
  return useQuery({
    queryKey: [...BOOKINGS, "window"],
    queryFn: () => apiGet("/bookings/window", bookingRulesSchema),
    refetchInterval: HALF_A_MINUTE,
  });
}

export function useBookings(list: BookingList, enabled = true) {
  return useQuery({
    queryKey: [...BOOKINGS, list],
    queryFn: () => apiGet(`/bookings/${list}`, z.array(bookingSchema)),
    enabled,
    refetchInterval: HALF_A_MINUTE,
  });
}

// Events show their room, so they are refreshed too.
export function useRefreshBookings() {
  const queryClient = useQueryClient();
  return () => Promise.all([BOOKINGS, ["events"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

export function useSaveWindow() {
  return useMutation({
    mutationFn: (times: BookingWindow) => apiPatch("/bookings/window", times, savedWindowSchema),
    onSettled: useRefreshBookings(),
  });
}

// For admins, with the number of requests that are still waiting.
export function useBookingSettings() {
  return useQuery({
    queryKey: [...BOOKINGS, "settings"],
    queryFn: () => apiGet("/bookings/settings", bookingSettingsSchema),
  });
}

export function useSaveBookingSettings() {
  return useMutation({
    mutationFn: (changes: ChangeBookingSettings) => apiPatch("/bookings/settings", changes, z.null()),
    onSettled: useRefreshBookings(),
  });
}

// A normal request, for one exact room and time.
export function useRequestRoom() {
  return useMutation({
    mutationFn: (booking: NewBooking) => apiPost("/bookings", booking, z.object({ id: z.uuid() })),
    onSettled: useRefreshBookings(),
  });
}

export function useBlockRooms() {
  return useMutation({
    mutationFn: (block: NewBlock) => apiPost("/bookings/blocks", block, blockResultSchema),
    onSettled: useRefreshBookings(),
  });
}

export function useUnblockRoom() {
  return useMutation({
    mutationFn: (id: string) => apiDelete(`/bookings/blocks/${id}`),
    onSettled: useRefreshBookings(),
  });
}

export type BookingAction = { id: string } & ({ type: "approve" | "cancel" } | { type: "reject"; reason: string });

// Refreshes after a refusal too: it usually means that someone else was faster.
export function useBookingAction() {
  return useMutation({
    mutationFn: (action: BookingAction) =>
      apiPost(
        `/bookings/${action.id}/${action.type}`,
        action.type === "reject" ? { reason: action.reason } : {},
        z.null(),
      ),
    onSettled: useRefreshBookings(),
  });
}
