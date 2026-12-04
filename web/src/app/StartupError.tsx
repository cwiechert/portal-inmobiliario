import { en } from '@/i18n/en';
import { EnvError } from '@/lib/env';

/** Shown instead of the app when the backend cannot be loaded, most often a bad web/.env.local. */
export function StartupError({ error }: { error: unknown }) {
  const message = error instanceof EnvError ? en.startup[error.problem] : en.startup.unknown;
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div role="alert" className="flex max-w-lg flex-col gap-2">
        <h1 className="text-2xl font-semibold">{en.startup.title}</h1>
        <p className="text-sm">{message}</p>
      </div>
    </main>
  );
}
