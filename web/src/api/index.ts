import { createContext, use } from 'react';
import type { Api } from './types';

/**
 * Loads the backend: the in-memory mock in mode `mock`, Supabase otherwise. Both imports are
 * dynamic and `MODE` is replaced at build time, so a normal build drops the mock branch entirely
 * and mock mode never loads supabase-js.
 */
export async function loadApi(): Promise<Api> {
  if (import.meta.env.MODE === 'mock') {
    const { mockApi } = await import('./mockApi');
    return mockApi;
  }
  const { supabaseApi } = await import('./supabaseApi');
  return supabaseApi;
}

export const ApiContext = createContext<Api | null>(null);

export function useApi(): Api {
  const api = use(ApiContext);
  if (!api) {
    throw new Error('useApi() needs an <ApiContext> provider above it');
  }
  return api;
}
