import {
  addMemberResultSchema,
  type EntryTimes,
  importResultSchema,
  MAX_CSV_LENGTH,
  memberListSchema,
  type Permission,
  type Role,
  roleSchema,
  TOO_MANY_PEOPLE,
} from "@fest/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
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
  const navigate = useNavigate();
  const refresh = useRefreshRoles();
  return useMutation({
    mutationFn: () => apiDelete(`/roles/${roleId}`),
    onSuccess: () => {
      navigate("/roles"); // first, because the page of the role is about to stop existing
      return refresh();
    },
  });
}

// No role ids means everyone, whatever their role.
export function useMembers(filter: { search: string; roleIds: string[]; page: number }) {
  return useQuery({
    queryKey: ["roles", "members", filter],
    queryFn: () => {
      const query = new URLSearchParams({ search: filter.search, page: String(filter.page) });
      if (filter.roleIds.length > 0) query.set("roles", filter.roleIds.join(","));
      return apiGet(`/members?${query}`, memberListSchema);
    },
    placeholderData: keepPreviousData, // keep showing the old list while a search loads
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

export function useRename(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (displayName: string) => apiPatch(`/members/${userId}/name`, { displayName }, z.null()),
    onSuccess: () => queryClient.invalidateQueries(), // every page may show the name
  });
}

export function useSetEntryTimes(userId: string) {
  return useMutation({
    mutationFn: (times: EntryTimes) => apiPatch(`/members/${userId}/entry-times`, times, z.null()),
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

export function useImportMembers() {
  return useMutation({
    mutationFn: async (file: File) => {
      if (file.size > MAX_CSV_LENGTH) throw new Error(`This file is too large. ${TOO_MANY_PEOPLE}`);
      return apiPost("/roles/import", { csv: await file.text() }, z.array(importResultSchema));
    },
    onSuccess: useRefreshRoles(),
  });
}
