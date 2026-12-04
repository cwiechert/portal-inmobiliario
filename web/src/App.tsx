import { en } from '@/i18n/en';

export function App() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-2 p-6">
      <h1 className="text-2xl font-semibold">{en.app.name}</h1>
      <p className="text-muted-foreground">{en.app.tagline}</p>
    </main>
  );
}
