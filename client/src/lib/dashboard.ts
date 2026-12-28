import { dashboardSchema } from "@fest/shared";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./api";

export function useDashboard() {
  return useQuery({
    queryKey: ["dashboard"],
    queryFn: () => apiGet("/dashboard", dashboardSchema),
    refetchInterval: 5_000, // only while the page is being looked at
  });
}
