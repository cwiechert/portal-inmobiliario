import { type FormEvent, useState } from 'react';
import { useApi } from '@/api';
import { ApiError, type ApiErrorCode } from '@/api/types';
import { MarkerDot } from '@/components/MarkerDot';
import { Button } from '@/components/ui/button';
import { en } from '@/i18n/en';

/** Email and password only: sign-ups are closed, and the one account is created in Supabase. */
export function LoginPage() {
  const api = useApi();
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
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

  // 16 px text in the fields on a touch screen: a smaller size makes iOS zoom the page on focus.
  const field =
    'h-9 rounded-lg border border-input bg-background px-3 text-sm font-normal max-md:h-11 pointer-coarse:text-base';

  return (
    <main className="flex min-h-svh items-center justify-center bg-secondary p-6">
      <form
        onSubmit={handleSubmit}
        className="flex w-full max-w-xs flex-col gap-4 rounded-xl border bg-background p-6"
      >
        <div className="flex flex-col gap-1 pb-1">
          <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <MarkerDot />
            {en.app.name}
          </h1>
          <p className="text-sm text-muted-foreground">{en.app.tagline}</p>
        </div>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {en.login.email}
          <input
            name="email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            required
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {en.login.password}
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className={field}
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {en.errors[error]}
          </p>
        )}
        {/* `aria-disabled`: a `disabled` button would drop the focus it has while signing in. */}
        <Button type="submit" size="lg" aria-disabled={pending}>
          {pending ? en.login.submitting : en.login.submit}
        </Button>
      </form>
    </main>
  );
}
