import { useMutation, useQueryClient, type UseMutationResult } from "@tanstack/react-query";
import { ApiError, deleteAll, deleteDeal, importBackup, saveDeals, saveSettings, saveTheme } from "../lib/api-client";
import type { Backup } from "../lib/import-backup";
import type { DealInput, Ledger, Settings, ThemeId } from "../types";
import { LEDGER_KEY } from "./useSalesQueries";

function useLedgerMutation<T>(send: (input: T) => Promise<Ledger>): UseMutationResult<Ledger, Error, T> {
  const client = useQueryClient();
  return useMutation<Ledger, Error, T>({
    mutationFn: send,
    // Stop a slower background refresh from putting the old copy back.
    onMutate: async () => { await client.cancelQueries({ queryKey: LEDGER_KEY }); },
    onSuccess: async (ledger) => {
      // A refresh that began mid-save may hold the older copy.
      await client.cancelQueries({ queryKey: LEDGER_KEY });
      client.setQueryData(LEDGER_KEY, ledger);
    },
    onError: (error) => {
      if (error instanceof ApiError && (error.status === 401 || error.status === 409)) client.invalidateQueries({ queryKey: LEDGER_KEY });
    },
  });
}

export const useSaveDeals = (): UseMutationResult<Ledger, Error, DealInput[]> => useLedgerMutation(saveDeals);
export const useImport = (): UseMutationResult<Ledger, Error, Backup> => useLedgerMutation(importBackup);
export const useDeleteDeal = (): UseMutationResult<Ledger, Error, string> => useLedgerMutation(deleteDeal);
export const useSaveSettings = (): UseMutationResult<Ledger, Error, Settings> => useLedgerMutation(saveSettings);
export const useSaveTheme = (): UseMutationResult<Ledger, Error, ThemeId> => useLedgerMutation(saveTheme);
export const useDeleteAll = (): UseMutationResult<Ledger, Error, void> => useLedgerMutation(() => deleteAll());
