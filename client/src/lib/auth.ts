import { currentUserSchema, type DemoRole, demoRoleSchema, type Profile } from "@fest/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { z } from "zod";
import { apiGet, apiPatch, apiPost } from "./api";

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

// The demo accounts on offer. Empty when the server has demo login switched off.
export function useDemoRoles() {
  return useQuery({ queryKey: ["demo-roles"], queryFn: () => apiGet("/auth/demo", z.array(demoRoleSchema)) });
}

export function useDemoLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (role: DemoRole) => apiPost("/auth/demo", { role }, currentUserSchema),
    onSuccess: (user) => queryClient.setQueryData(ME, user),
  });
}

export function useLogout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost("/auth/logout", {}, z.null()),
    onSuccess: () => {
      navigate("/"); // the next person starts at their own home page
      queryClient.setQueryData(ME, null);
      // Forget everything else, so the next person on this computer cannot see it.
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
    },
  });
}

// Ends the sign-ins on all other devices; this one stays.
export function useLogoutElsewhere() {
  return useMutation({ mutationFn: () => apiPost("/auth/logout-elsewhere", {}, z.object({ count: z.number() })) });
}

// The name chosen right after the first sign-in.
export function useChooseName() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (displayName: string) => apiPost("/auth/name", { displayName }, currentUserSchema),
    onSuccess: (user) => queryClient.setQueryData(ME, user),
    // Perhaps it was already chosen in another tab, so look again.
    onError: () => queryClient.invalidateQueries({ queryKey: ME }),
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (profile: Profile) => apiPatch("/auth/me", profile, currentUserSchema),
    onSuccess: (user) => {
      queryClient.setQueryData(ME, user);
      // Lists such as Members show the name too, so fetch them again.
      queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "me" });
    },
  });
}
