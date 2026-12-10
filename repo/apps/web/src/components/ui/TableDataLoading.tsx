import { Skeleton } from "./Skeleton";

type TableDataLoadingProps = {
  columns?: number;
  rows?: number;
};

export function TableDataLoading({ columns = 6, rows = 10 }: TableDataLoadingProps) {
  return (
    <div role="status" aria-label="Loading data" aria-live="polite" className="space-y-0">
      {Array.from({ length: rows }, (_, row) => (
        <div
          key={row}
          className="grid min-h-[52px] items-center gap-4 border-b border-[var(--color-line)] px-4 py-3"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: columns }, (_, column) => (
            <Skeleton
              key={column}
              className={`h-3 ${column === 0 ? "w-3/4" : column === columns - 1 ? "w-1/2 justify-self-end" : "w-2/3"}`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
