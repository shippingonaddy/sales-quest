import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { ApiError, fetchLedger } from "../lib/api-client";
import type { Ledger } from "../types";

export const LEDGER_KEY = ["ledger"] as const;

export function useLedgerQuery(): UseQueryResult<Ledger, Error> {
  return useQuery<Ledger, Error>({
    queryKey: LEDGER_KEY,
    queryFn: fetchLedger,
    // A signed-out reply is an answer, not a failure worth repeating.
    retry: (count, error) => !(error instanceof ApiError && error.status === 401) && count < 2,
  });
}
