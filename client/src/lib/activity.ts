import { activityFilterSchema, activityListSchema, type FindKind, foundSchema } from "@fest/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { apiGet } from "./api";

type FilterName = Exclude<keyof typeof activityFilterSchema.shape, "page">;
export type FilterChanges = Partial<Record<FilterName, string | undefined>>;

// The filters live in the address of the page. So the back button undoes one, reloading keeps them,
// and an admin can send another admin a link to exactly what they see.
export function useActivityFilter() {
  const [params, setParams] = useSearchParams();
  const filter = activityFilterSchema.parse(Object.fromEntries(params));

  function change(changes: FilterChanges) {
    setParams((now) => {
      const next = new URLSearchParams(now);
      next.delete("page"); // another filter starts from its first page
      for (const [name, value] of Object.entries(changes)) {
        if (value) next.set(name, value);
        else next.delete(name);
      }
      return next;
    });
  }
  function openPage(page: number) {
    setParams((now) => {
      const next = new URLSearchParams(now);
      next.set("page", String(page));
      return next;
    });
  }
  return { filter, query: params.toString(), change, openPage, clear: () => setParams({}) };
}

export function useActivity(query: string, live: boolean) {
  return useQuery({
    queryKey: ["activity", query],
    queryFn: () => apiGet(`/activity?${query}`, activityListSchema),
    placeholderData: keepPreviousData,
    refetchInterval: live && 5_000, // older pages would move while someone reads them
  });
}

export function useFind(kind: FindKind, search: string) {
  return useQuery({
    queryKey: ["activity-find", kind, search],
    queryFn: () => apiGet(`/activity/find/${kind}?search=${encodeURIComponent(search)}`, foundSchema),
    placeholderData: keepPreviousData,
  });
}

// The value, but only once it has not changed for a moment. Saves a request for every letter.
export function useSettled<T>(value: T, milliseconds = 250): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), milliseconds);
    return () => clearTimeout(timer);
  }, [value, milliseconds]);
  return settled;
}
