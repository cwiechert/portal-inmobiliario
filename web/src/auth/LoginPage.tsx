import { type FormEvent, useState } from 'react';
import { useApi } from '@/api';
import { ApiError, type ApiErrorCode } from '@/api/types';
import { en } from '@/i18n/en';

/** Email and password only: sign-ups are closed, and the one account is created in Supabase. */
export function LoginPage() {
  const api = useApi();
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      // On success AuthProvider hears about the new session and replaces this page.
      await api.signIn(String(form.get('email') ?? ''), String(form.get('password') ?? ''));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.code : 'unknown');
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <form onSubmit={handleSubmit} className="flex w-full max-w-sm flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">{en.app.name}</h1>
          <p className="text-sm text-muted-foreground">{en.app.tagline}</p>
        </div>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {en.login.email}
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            className="rounded-md border border-input px-3 py-2 font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {en.login.password}
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="rounded-md border border-input px-3 py-2 font-normal"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {en.errors[error]}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60"
        >
          {pending ? en.login.submitting : en.login.submit}
        </button>
      </form>
    </main>
  );
}
