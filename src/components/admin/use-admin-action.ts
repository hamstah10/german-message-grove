import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

type Result = { ok: true } | { ok: false; error: string };

/** Runs an owner action, shows the outcome and reloads the admin data. */
export function useAdminAction<TInput, TResult extends Result>(
  action: (input: TInput) => Promise<TResult>,
  options: { success: string; onDone?: (result: Extract<TResult, { ok: true }>) => void },
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(options.success);
      // Some actions succeed with a note the owner must see (for example a sandbox eSIM that cannot be installed).
      const warning = (result as { warning?: unknown }).warning;
      if (typeof warning === "string") toast.warning(warning, { duration: 20_000 });
      options.onDone?.(result as Extract<TResult, { ok: true }>);
    },
    onError: () => toast.error("Die Aktion ist fehlgeschlagen. Bitte versuche es erneut."),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });
}
