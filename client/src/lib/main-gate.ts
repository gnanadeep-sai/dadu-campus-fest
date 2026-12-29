import { attendeePassSchema, type Direction, gateHistorySchema, gateMovementSchema } from "@fest/shared";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { apiGet, apiPost } from "./api";

export function useGateScan() {
  return useMutation({
    mutationFn: (scan: { code: string; direction: Direction }) => apiPost("/main-gate", scan, gateMovementSchema),
  });
}

export function useGateHistory(list: "guests" | "attendees", page: number) {
  return useQuery({
    queryKey: ["gate-history", list, page],
    queryFn: () => apiGet(`/main-gate/history/${list}?page=${page}`, gateHistorySchema),
    placeholderData: keepPreviousData,
    refetchInterval: 10_000,
  });
}

export function useAttendeePass() {
  return useQuery({
    queryKey: ["attendee-pass"],
    queryFn: () => apiGet("/main-gate/pass", attendeePassSchema),
    refetchInterval: 5_000, // to notice when it is scanned
  });
}
