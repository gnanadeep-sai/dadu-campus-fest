import {
  type ByHand,
  clubWishesSchema,
  type ConfirmPlan,
  type Draft,
  flexibleRequestSchema,
  type MoveBooking,
  type NewFlexibleRequest,
  searchLineSchema,
  type SearchPlan,
  waitingRequestSchema,
} from "@fest/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { z } from "zod";
import { apiGet, apiLines, apiPost } from "./api";
import { BOOKINGS, HALF_A_MINUTE, useRefreshBookings } from "./bookings";

export function useOwnRequests(enabled: boolean) {
  return useQuery({
    queryKey: [...BOOKINGS, "flexible", "mine"],
    queryFn: () => apiGet("/allotment/requests/mine", z.array(flexibleRequestSchema)),
    refetchInterval: HALF_A_MINUTE,
    enabled,
  });
}

// For coordinators, with what they decided by hand.
export function useWaitingRequests(enabled = true) {
  return useQuery({
    queryKey: [...BOOKINGS, "flexible", "waiting"],
    queryFn: () => apiGet("/allotment/requests/waiting", z.array(waitingRequestSchema)),
    refetchInterval: HALF_A_MINUTE,
    enabled,
  });
}

// What the club of an approved booking asked for.
export function useWishes(bookingId: string) {
  return useQuery({
    queryKey: [...BOOKINGS, "wishes", bookingId],
    queryFn: () => apiGet(`/allotment/bookings/${bookingId}/wishes`, clubWishesSchema),
  });
}

export function useMoveBooking() {
  return useMutation({
    mutationFn: ({ id, ...place }: MoveBooking & { id: string }) => apiPost(`/allotment/bookings/${id}/move`, place, z.null()),
    onSettled: useRefreshBookings(),
  });
}

export function useSetByHand() {
  return useMutation({
    mutationFn: ({ id, ...byHand }: ByHand & { id: string }) => apiPost(`/allotment/requests/${id}/by-hand`, byHand, z.null()),
    onSettled: useRefreshBookings(),
  });
}

export function useAskFlexible() {
  return useMutation({
    mutationFn: (request: NewFlexibleRequest) => apiPost("/allotment/requests", request, z.object({ id: z.uuid() })),
    onSettled: useRefreshBookings(),
  });
}

type FlexibleAction = { id: string } & ({ type: "withdraw" } | { type: "reject"; reason: string });

export function useFlexibleAction() {
  return useMutation({
    mutationFn: (action: FlexibleAction) =>
      apiPost(
        `/allotment/requests/${action.id}/${action.type}`,
        action.type === "reject" ? { reason: action.reason } : {},
        z.null(),
      ),
    onSettled: useRefreshBookings(),
  });
}

export function useConfirmPlan() {
  return useMutation({
    mutationFn: (plan: ConfirmPlan) => apiPost("/allotment/confirm", plan, z.null()),
    onSettled: useRefreshBookings(),
  });
}

interface Progress {
  plans: number;
  placed: number;
  total: number;
}

// The search takes a few seconds and tells us how far it is, which useMutation alone cannot show.
export function useSearchPlan() {
  const [progress, setProgress] = useState<Progress | null>(null);
  const stopper = useRef<AbortController | null>(null);
  const search = useMutation({
    mutationFn: async (options: SearchPlan): Promise<Draft | null> => {
      const controller = new AbortController();
      stopper.current = controller;
      setProgress(null);
      let draft: Draft | null = null;
      try {
        await apiLines("/allotment/search", options, searchLineSchema, controller.signal, (line) => {
          if (line.type === "progress") setProgress(line);
          else draft = line.draft;
        });
      } catch (error) {
        if (controller.signal.aborted) return null; // stopped on purpose
        throw error;
      }
      if (!draft) throw new Error("The search ended too early. Please try again");
      return draft;
    },
  });
  // The server notices that we stopped listening, and stops searching.
  return { search, progress, stop: () => stopper.current?.abort() };
}
