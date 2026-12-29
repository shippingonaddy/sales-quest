import { useMutation, useQueryClient, type UseMutationResult } from "@tanstack/react-query";
import { ApiError, deleteAll, deleteDeal, saveDeals, saveSettings } from "../lib/api-client";
import type { DealInput, Ledger, Settings } from "../types";
import { LEDGER_KEY } from "./useSalesQueries";

function useLedgerMutation<T>(send: (input: T) => Promise<Ledger>): UseMutationResult<Ledger, Error, T> {
  const client = useQueryClient();
  return useMutation<Ledger, Error, T>({
    mutationFn: send,
    // Stop a slower background refresh from putting the old copy back.
    onMutate: async () => { await client.cancelQueries({ queryKey: LEDGER_KEY }); },
    onSuccess: (ledger) => client.setQueryData(LEDGER_KEY, ledger),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) client.invalidateQueries({ queryKey: LEDGER_KEY });
    },
  });
}

export const useSaveDeals = (): UseMutationResult<Ledger, Error, DealInput[]> => useLedgerMutation(saveDeals);
export const useDeleteDeal = (): UseMutationResult<Ledger, Error, string> => useLedgerMutation(deleteDeal);
export const useSaveSettings = (): UseMutationResult<Ledger, Error, Settings> => useLedgerMutation(saveSettings);
export const useDeleteAll = (): UseMutationResult<Ledger, Error, void> => useLedgerMutation(() => deleteAll());
