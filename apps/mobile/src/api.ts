import { createTRPCClient, httpBatchLink, TRPCClientError } from '@trpc/client';
import superjson from 'superjson';
import { getAccessToken, refreshSession } from './auth';
import { API_BASE_URL } from './theme';

// Mobile keeps a small local contract so Metro never imports server-only code.
export const api = createTRPCClient<any>({
  links: [httpBatchLink({
    url: `${API_BASE_URL}/api/trpc`,
    transformer: superjson,
    headers: () => {
      const token = getAccessToken();
      return token ? { Authorization: `Bearer ${token}` } : {};
    },
  })],
}) as any;

export async function authenticated<T>(call: () => Promise<T>): Promise<T> {
  try { return await call(); }
  catch (error) {
    if (error instanceof TRPCClientError && error.data?.code === 'UNAUTHORIZED') {
      const refreshed = await refreshSession();
      if (refreshed) return call();
    }
    throw error;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}
