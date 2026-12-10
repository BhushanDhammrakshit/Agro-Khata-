import { Skeleton } from "./Skeleton";

type PageLoadingProps = {
  variant?: "dashboard" | "form" | "invoice" | "table";
};

export function PageLoading({ variant = "table" }: PageLoadingProps) {
  if (variant === "dashboard") {
    return (
      <div role="status" aria-label="Loading dashboard" aria-live="polite" className="space-y-6">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="space-y-3 border-y border-[var(--color-border)] bg-[var(--color-paper-light)] px-4 py-4">
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-7 w-3/4" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-16 w-full border border-[var(--color-border)]" />
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 2 }, (_, index) => (
            <div key={index} className="space-y-3 border border-[var(--color-border)] bg-[var(--color-paper-light)] p-4">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-5 w-1/3" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === "invoice") {
    return (
      <div role="status" aria-label="Loading invoice" aria-live="polite" className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap justify-end gap-2">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-9 w-24 border border-[var(--color-border)]" />
          ))}
        </div>
        <div className="border border-[var(--color-border)] bg-[var(--color-paper-light)]">
          <div className="flex justify-between gap-6 border-b border-[var(--color-line)] p-6">
            <div className="w-1/2 space-y-3"><Skeleton className="h-6 w-3/4" /><Skeleton className="h-3 w-full" /></div>
            <div className="w-1/3 space-y-3"><Skeleton className="h-3 w-full" /><Skeleton className="h-6 w-2/3" /></div>
          </div>
          <div className="grid gap-6 border-b border-[var(--color-line)] p-6 sm:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="space-y-3"><Skeleton className="h-3 w-1/2" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-3/4" /></div>
            ))}
          </div>
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="flex min-h-[52px] items-center gap-4 border-b border-[var(--color-line)] px-6">
              <Skeleton className="h-3 w-1/4" />
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className="h-3 w-1/5" />
              <Skeleton className="ml-auto h-3 w-1/6" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === "form") {
    return (
      <div role="status" aria-label="Loading form data" aria-live="polite" className="space-y-5">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="space-y-4 border border-[var(--color-border)] bg-[var(--color-paper-light)] p-5">
            <Skeleton className="h-4 w-1/4" />
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 4 }, (_, field) => (
                <Skeleton key={field} className="h-10 w-full border border-[var(--color-border)]" />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div role="status" aria-label="Loading page" aria-live="polite" className="border border-[var(--color-border)] bg-[var(--color-paper-light)]">
      {Array.from({ length: 10 }, (_, index) => (
        <div key={index} className="flex min-h-[52px] items-center gap-4 border-b border-[var(--color-line)] px-4">
          <Skeleton className="h-3 w-1/4" />
          <Skeleton className="h-3 w-1/3" />
          <Skeleton className="h-3 w-1/5" />
          <Skeleton className="ml-auto h-3 w-1/6" />
        </div>
      ))}
    </div>
  );
}
