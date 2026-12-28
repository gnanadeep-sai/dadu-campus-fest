import { attendeePassSchema, type Direction, gateMovementSchema, mainGateSchema } from "@fest/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "./api";

const GATE = ["main-gate"];

export function useMainGate() {
  return useQuery({
    queryKey: GATE,
    queryFn: () => apiGet("/main-gate", mainGateSchema),
    refetchInterval: 5_000, // others scan at the same gate
  });
}

export function useGateScan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (scan: { code: string; direction: Direction }) => apiPost("/main-gate", scan, gateMovementSchema),
    onSettled: () => {
      // Not returned: the next person can be scanned before the list has been refreshed.
      void queryClient.invalidateQueries({ queryKey: GATE });
    },
  });
}

export function useAttendeePass() {
  return useQuery({
    queryKey: ["attendee-pass"],
    queryFn: () => apiGet("/main-gate/pass", attendeePassSchema),
    refetchInterval: 5_000, // to notice when it is scanned
  });
}
