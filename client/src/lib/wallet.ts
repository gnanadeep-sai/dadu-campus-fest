import {
  type BuyCoupon,
  type Charge,
  payCodeSchema,
  saleSchema,
  salesSchema,
  walletSchema,
} from "@fest/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiGet, apiPost } from "./api";

const WALLET = ["wallet"];
const TWO_SECONDS = 2000;
const HALF_A_MINUTE = 30_000;

// "often" is for while a QR is on screen, so the buyer sees at once that it was paid.
export function useWallet(often = false) {
  return useQuery({
    queryKey: [...WALLET, "mine"],
    queryFn: () => apiGet("/wallet", walletSchema),
    refetchInterval: often ? TWO_SECONDS : HALF_A_MINUTE,
  });
}

// Each code is used once, so it is never kept after the popup closes.
export function usePayCode() {
  return useQuery({
    queryKey: ["pay-code"],
    queryFn: () => apiPost("/wallet/code", {}, payCodeSchema),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
}

export function useSales() {
  return useQuery({
    queryKey: [...WALLET, "sales"],
    queryFn: () => apiGet("/wallet/sales", salesSchema),
    refetchInterval: HALF_A_MINUTE,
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

export function useCharge() {
  return useMutation({
    mutationFn: (payment: Charge) => apiPost("/wallet/charge", payment, saleSchema),
    onSettled: useRefreshWallet(),
  });
}

export function useRefund() {
  return useMutation({
    mutationFn: (id: string) => apiPost(`/wallet/sales/${id}/refund`, {}, z.null()),
    onSettled: useRefreshWallet(),
  });
}
