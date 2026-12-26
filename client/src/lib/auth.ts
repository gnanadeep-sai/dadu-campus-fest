import { currentUserSchema } from "@fest/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiGet, apiPost } from "./api";

const ME = ["me"];

// The logged-in person, or null if nobody is.
export function useCurrentUser() {
  return useQuery({ queryKey: ME, queryFn: () => apiGet("/auth/me", currentUserSchema.nullable()) });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (credential: string) => apiPost("/auth/google", { credential }, currentUserSchema),
    onSuccess: (user) => queryClient.setQueryData(ME, user),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost("/auth/logout", {}, z.null()),
    onSuccess: () => {
      queryClient.setQueryData(ME, null);
      // Forget everything else, so the next person on this computer cannot see it.
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
    },
  });
}
