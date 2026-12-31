import { festDatesSchema } from "@fest/shared";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./api";

// When the fest starts and ends. Known without signing in.
export const useFestDates = () => useQuery({ queryKey: ["fest-dates"], queryFn: () => apiGet("/fest-dates", festDatesSchema) });
