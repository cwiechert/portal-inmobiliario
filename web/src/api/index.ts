import { createContext, use } from 'react';
import type { Api } from './types';

/**
 * Loads the backend. The import is dynamic so that supabase-js stays out of the main chunk and,
 * from milestone 6, mock mode can load its own implementation instead.
 */
export async function loadApi(): Promise<Api> {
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
