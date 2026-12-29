import { admittedSchema, type CheckIn, gatePageSchema, gateSchema, type NewPasses, type Pass, passSchema } from "@fest/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiGet, apiPost } from "./api";

const PASSES = ["passes"];

// "often" while a pass is on the screen, so it turns to "You're in" soon after the scan.
export function usePasses(often = false) {
  return useQuery({
    queryKey: [...PASSES, "mine"],
    queryFn: () => apiGet("/passes/mine", z.array(passSchema)),
    refetchInterval: often ? 2_000 : 30_000,
  });
}

// One entry for each event, with all the passes this person has for it.
export function byEvent(passes: Pass[]) {
  const groups = new Map<string, { id: string; event: Pass["event"]; cancelled: boolean; passes: Pass[] }>();
  for (const pass of passes) {
    const { event, cancelled } = pass;
    const group = groups.get(event.id) ?? { id: event.id, event, cancelled, passes: [] };
    group.passes.push(pass);
    groups.set(event.id, group);
  }
  return [...groups.values()];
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

export function useGetPasses() {
  return useMutation({
    mutationFn: (wanted: NewPasses) => apiPost("/passes", wanted, z.object({ id: z.uuid() })),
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
