import {
  type BuyCoupon,
  earningsSchema,
  lastPurchaseSchema,
  ownStallSchema,
  type PayStall,
  paymentSchema,
  type SaleNote,
  salesSchema,
  stallSchema,
  stallsSchema,
  walletSchema,
} from "@fest/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiGet, apiPost } from "./api";

const WALLET = ["wallet"];
const TWO_SECONDS = 2000;
const HALF_A_MINUTE = 30_000;

export function useWallet(page: number, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...WALLET, "mine", page],
    queryFn: () => apiGet(`/wallet?page=${page}`, walletSchema),
    placeholderData: keepPreviousData, // keep showing the old page while the next one loads
    refetchInterval: HALF_A_MINUTE,
  });
}

export function useStalls() {
  return useQuery({
    queryKey: [...WALLET, "stalls"],
    queryFn: () => apiGet("/wallet/stalls", stallsSchema),
    refetchInterval: HALF_A_MINUTE,
  });
}

// Not a query, because it is asked once per scan and nothing has to be kept.
export function useFindStall() {
  return useMutation({ mutationFn: (code: string) => apiGet(`/wallet/stalls/${code}`, stallSchema) });
}

// What this person paid last, to the stall with this code or for this event.
export function useLastPurchase(from: { stall: string } | { event: string }) {
  const path = "stall" in from ? `/wallet/stalls/${from.stall}/last` : `/wallet/events/${from.event}/last`;
  return useQuery({ queryKey: [...WALLET, "last", path], queryFn: () => apiGet(path, lastPurchaseSchema) });
}

export function useOwnStall() {
  return useQuery({
    queryKey: [...WALLET, "stall"],
    queryFn: () => apiGet("/wallet/stall", ownStallSchema),
    refetchInterval: HALF_A_MINUTE, // it may be stopped from another device
  });
}

// Stops payments to the stall, or starts them again.
export function useSetStallOpen() {
  return useMutation({
    mutationFn: (open: boolean) => apiPost("/wallet/stall/open", { open }, ownStallSchema),
    onSettled: useRefreshWallet(),
  });
}

// Often, because the stall waits for the payment to appear before handing over the food.
export function useSales(page: number, search: string) {
  return useQuery({
    queryKey: [...WALLET, "sales", page, search],
    queryFn: () => apiGet(`/wallet/sales?${new URLSearchParams({ page: String(page), search })}`, salesSchema),
    placeholderData: keepPreviousData,
    refetchInterval: TWO_SECONDS,
  });
}

export function useEarnings() {
  return useQuery({
    queryKey: [...WALLET, "earnings"],
    queryFn: () => apiGet("/wallet/earnings", earningsSchema),
    refetchInterval: TWO_SECONDS,
  });
}

function useRefreshWallet() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: WALLET });
}

export function useBuyCoupon() {
  return useMutation({
    mutationFn: (coupon: BuyCoupon) => apiPost("/wallet/coupons", coupon, z.number()),
    onSettled: useRefreshWallet(),
  });
}

export function usePayStall() {
  return useMutation({
    mutationFn: (payment: PayStall) => apiPost("/wallet/pay", payment, paymentSchema),
    onSettled: useRefreshWallet(),
  });
}

export function useSaleNote(id: string) {
  return useMutation({
    mutationFn: (note: SaleNote) => apiPost(`/wallet/sales/${id}/note`, note, z.null()),
    onSettled: useRefreshWallet(),
  });
}

export function useRefund() {
  return useMutation({
    mutationFn: (id: string) => apiPost(`/wallet/sales/${id}/refund`, {}, z.null()),
    onSettled: useRefreshWallet(),
  });
}
