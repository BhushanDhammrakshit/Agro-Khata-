import { Skeleton } from "./Skeleton";

type CardDataLoadingProps = {
  count?: number;
};

export function CardDataLoading({ count = 3 }: CardDataLoadingProps) {
  return (
    <div role="status" aria-label="Loading data" aria-live="polite" className="space-y-3">
      {Array.from({ length: count }, (_, index) => (
        <article key={index} aria-hidden="true" className="border border-[var(--color-border)] bg-[var(--color-paper-light)] p-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3 w-1/4" />
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
            </div>
            <Skeleton className="h-5 w-1/4" />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[var(--color-line)] pt-3">
            <div className="space-y-2"><Skeleton className="h-3 w-1/2" /><Skeleton className="h-4 w-3/4" /></div>
            <div className="space-y-2"><Skeleton className="h-3 w-1/2" /><Skeleton className="h-4 w-3/4" /></div>
          </div>
        </article>
      ))}
    </div>
  );
}
