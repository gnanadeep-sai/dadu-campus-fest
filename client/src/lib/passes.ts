import { admittedSchema, type CheckIn, gatePageSchema, gateSchema, type NewPass, passSchema } from "@fest/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiDelete, apiGet, apiPost } from "./api";

const PASSES = ["passes"];

// "often" while a pass is on the screen, so it turns to "You're in" soon after the scan.
export function usePasses({ often = false, enabled = true } = {}) {
  return useQuery({
    queryKey: [...PASSES, "mine"],
    queryFn: () => apiGet("/passes/mine", z.array(passSchema)),
    refetchInterval: often ? 2_000 : 30_000,
    enabled,
  });
}

// The schedule shows who has a pass, and the wallet pays for it, so both are refreshed too.
function useRefreshPasses() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: PASSES }),
      queryClient.invalidateQueries({ queryKey: ["events"] }),
      queryClient.invalidateQueries({ queryKey: ["wallet"] }),
    ]);
}

export function useGetPass() {
  return useMutation({
    mutationFn: (pass: NewPass) => apiPost("/passes", pass, z.object({ id: z.uuid() })),
    onSettled: useRefreshPasses(),
  });
}

export function useReturnPass() {
  return useMutation({
    mutationFn: (id: string) => apiDelete(`/passes/${id}`),
    onSettled: useRefreshPasses(),
  });
}

export function useGates() {
  return useQuery({
    queryKey: [...PASSES, "gates"],
    queryFn: () => apiGet("/passes/gates", z.array(gateSchema)),
    refetchInterval: 15_000,
  });
}

export function useGate(eventId: string) {
  return useQuery({
    queryKey: [...PASSES, "gates", eventId],
    queryFn: () => apiGet(`/passes/gates/${eventId}`, gatePageSchema),
    refetchInterval: 5_000, // other gates of the same event let people in too
  });
}

export function useCheckIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (scan: CheckIn) => apiPost("/passes/check-in", scan, admittedSchema),
    onSettled: () => {
      // Not returned: the next person can be scanned before the list has been refreshed.
      void queryClient.invalidateQueries({ queryKey: [...PASSES, "gates"] });
    },
  });
}
