import { MutationObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../http/api-error';
import { createQueryClient } from './query-client';

describe('mutations', () => {
  it('are never retried and report a 429', async () => {
    const onRateLimited = vi.fn();
    const mutationFn = vi.fn(() =>
      Promise.reject(new ApiError(429, ['Slow down'], 9)),
    );
    const observer = new MutationObserver(
      createQueryClient({ onRateLimited }),
      { mutationFn },
    );

    await expect(observer.mutate()).rejects.toThrow('Slow down');

    expect(mutationFn).toHaveBeenCalledTimes(1);
    expect(onRateLimited).toHaveBeenCalledWith(9);
  });
});
