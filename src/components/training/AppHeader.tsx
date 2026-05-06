import { Sparkles } from "lucide-react";

export function AppHeader() {
  return (
    <header className="mb-8 text-center">
      <div className="mb-6 flex items-center justify-center gap-3">
        <div className="relative">
          <div className="absolute -inset-2 rounded-full bg-gradient-to-r from-primary/30 to-accent/30 blur-lg animate-pulse" />
          <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary/80 text-primary-foreground shadow-lg">
            <Sparkles className="h-7 w-7" />
          </div>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl" style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}>
          TrainMate
        </h1>
      </div>
      <div className="mx-auto max-w-md">
        <div className="h-1 w-full rounded-full bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
      </div>
    </header>
  );
}
