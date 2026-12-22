import {
  useMutation,
  useQueryClient,
  type UseMutationOptions,
} from '@tanstack/react-query';
import { useId } from 'react';

/**
 * A mutation that ignores `mutate` while one is running. `isPending` cannot
 * guard this: two clicks can both arrive before the re-render that sets it.
 */
export function useSingleFlightMutation<TData, TVariables = void>(
  options: UseMutationOptions<TData, Error, TVariables>,
) {
  const queryClient = useQueryClient();
  const mutationKey = [useId()];
  const mutation = useMutation({ ...options, mutationKey });

  const mutate: typeof mutation.mutate = (...args) => {
    if (queryClient.isMutating({ mutationKey }) === 0) mutation.mutate(...args);
  };

  return { ...mutation, mutate };
}
