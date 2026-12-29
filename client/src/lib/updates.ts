import { type Updates, updatesSchema } from "@fest/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiGet, apiPost } from "./api";

const UPDATES = ["updates"];

export function useUpdates() {
  return useQuery({
    queryKey: UPDATES,
    queryFn: () => apiGet("/updates", updatesSchema),
    refetchInterval: 15_000,
  });
}

export function useMarkSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (upTo: number) => apiPost("/updates/seen", { upTo }, z.null()),
    // The number on the bell goes away at once.
    onMutate: (upTo) => queryClient.setQueryData<Updates>(UPDATES, (now) => now && { ...now, seen: Math.max(now.seen, upTo) }),
  });
}
