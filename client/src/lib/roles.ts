import {
  addMemberResultSchema,
  importResultSchema,
  MAX_CSV_LENGTH,
  memberListSchema,
  type Permission,
  type Role,
  roleSchema,
  TOO_MANY_PEOPLE,
} from "@fest/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiDelete, apiGet, apiPatch, apiPost } from "./api";

// Everything here is saved under a key starting with "roles", so refreshing ["roles"]
// refreshes the role list, the member counts and every member list together.
const ROLES = ["roles"];
const ROLE_LIST = ["roles", "list"];

function useRefreshRoles() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ROLES });
}

export function useRoles() {
  return useQuery({ queryKey: ROLE_LIST, queryFn: () => apiGet("/roles", z.array(roleSchema)) });
}

export function useCreateRole() {
  return useMutation({
    mutationFn: (name: string) => apiPost("/roles", { name }, roleSchema),
    onSuccess: useRefreshRoles(),
  });
}

export function useChangePermission(roleId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: { permission: Permission; allowed: boolean }) =>
      apiPatch(`/roles/${roleId}`, change, roleSchema),
    // Put the server's answer straight into the saved list, so the switch moves at once.
    onSuccess: (updated) =>
      queryClient.setQueryData<Role[]>(ROLE_LIST, (list) =>
        list?.map((role) => (role.id === updated.id ? updated : role)),
      ),
  });
}

export function useDeleteRole(roleId: string) {
  return useMutation({
    mutationFn: () => apiDelete(`/roles/${roleId}`),
    onSuccess: useRefreshRoles(),
  });
}

export function useMembers(roleId: string, search: string, page: number) {
  return useQuery({
    queryKey: ["roles", roleId, "members", search, page],
    queryFn: () =>
      apiGet(`/roles/${roleId}/members?${new URLSearchParams({ search, page: String(page) })}`, memberListSchema),
    placeholderData: keepPreviousData, // keep showing the old list while a search loads
  });
}

export function useAllMembers(filter: { search: string; roleIds: string[]; page: number }) {
  return useQuery({
    queryKey: ["roles", "everyone", filter],
    queryFn: () => {
      const query = new URLSearchParams({ search: filter.search, page: String(filter.page) });
      if (filter.roleIds.length > 0) query.set("roles", filter.roleIds.join(","));
      return apiGet(`/members?${query}`, memberListSchema);
    },
    placeholderData: keepPreviousData,
  });
}

// What to do with the selected people: give them a role, or remove them.
export type MemberAction = { userIds: string[]; roleId: string } | { userIds: string[]; roleId?: never };

export function useMemberAction() {
  return useMutation({
    mutationFn: (action: MemberAction) =>
      apiPost(action.roleId ? "/members/change-role" : "/members/remove", action, z.array(addMemberResultSchema)),
    onSuccess: useRefreshRoles(),
  });
}

export function useAddMembers(roleId: string) {
  return useMutation({
    mutationFn: (emails: string[]) =>
      apiPost(`/roles/${roleId}/members`, { emails }, z.array(addMemberResultSchema)),
    onSuccess: useRefreshRoles(),
  });
}

// Each person has one role, so adding them to another role moves them there.
export function useChangeRole() {
  return useMutation({
    mutationFn: async ({ email, roleId }: { email: string; roleId: string }) => {
      const [result] = await apiPost(`/roles/${roleId}/members`, { emails: [email] }, z.array(addMemberResultSchema));
      if (!result || result.status === "failed") {
        throw new Error(`${email}: ${result?.message ?? "could not be changed"}`);
      }
      return result;
    },
    onSuccess: useRefreshRoles(),
  });
}

export function useImportMembers() {
  return useMutation({
    mutationFn: async (file: File) => {
      if (file.size > MAX_CSV_LENGTH) throw new Error(`This file is too large. ${TOO_MANY_PEOPLE}`);
      return apiPost("/roles/import", { csv: await file.text() }, z.array(importResultSchema));
    },
    onSuccess: useRefreshRoles(),
  });
}

export function useRemoveMember(roleId: string) {
  return useMutation({
    mutationFn: (userId: string) => apiDelete(`/roles/${roleId}/members/${userId}`),
    onSuccess: useRefreshRoles(),
  });
}
