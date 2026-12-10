import Link from "next/link";
import type { ReactNode } from "react";
import type { Invoice } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { INVOICE_STATUS_TONE, formatStatusLabel } from "@/lib/status";
import { formatCompactINR, formatINR } from "@/lib/currency";

function formatDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "2-digit" }).format(
    new Date(year, month - 1, day),
  );
}

interface InvoiceMobileCardProps {
  invoice: Invoice;
  href: string;
  partyLabel: string;
  actions: ReactNode;
}

export function InvoiceMobileCard({ invoice, href, partyLabel, actions }: InvoiceMobileCardProps) {
  return (
    <article className="relative rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
      <Link
        href={href}
        aria-label={`Open invoice ${invoice.invoiceNo}`}
        className="absolute inset-0 z-10 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
      />
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-400">{partyLabel}</p>
          <p className="mt-0.5 truncate text-lg font-semibold text-slate-900">
            {invoice.partyName || "Not specified"}
          </p>
          <div className="mt-2">
            <Badge tone={INVOICE_STATUS_TONE[invoice.status]}>{formatStatusLabel(invoice.status)}</Badge>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm font-semibold text-emerald-700">{invoice.invoiceNo}</p>
          <p className="mt-1 text-sm text-slate-400">{formatDate(invoice.invoiceDate)}</p>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-400">Total</p>
            <p className="mt-1 break-words text-base font-semibold text-slate-800 min-[400px]:text-lg" title={formatINR(invoice.totalAmount)}>{formatCompactINR(invoice.totalAmount)}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-400">Balance</p>
            <p className="mt-1 break-words text-base font-semibold text-slate-800 min-[400px]:text-lg" title={formatINR(invoice.balanceAmount)}>{formatCompactINR(invoice.balanceAmount)}</p>
          </div>
        </div>
        <div className="relative z-20 flex justify-end">{actions}</div>
      </div>
    </article>
  );
}

export function InvoiceMobileCardSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading invoices" aria-live="polite" className="space-y-3">
      {Array.from({ length: count }, (_, index) => (
        <article key={index} aria-hidden="true" className="border border-[var(--color-border)] bg-[var(--color-paper-light)] p-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3 w-1/4" />
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="mt-2 h-4 w-1/3" />
            </div>
            <div className="w-1/3 space-y-2">
              <Skeleton className="ml-auto h-4 w-3/4" />
              <Skeleton className="ml-auto h-3 w-1/2" />
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[var(--color-line)] pt-3">
            <div className="space-y-2"><Skeleton className="h-3 w-1/2" /><Skeleton className="h-5 w-3/4" /></div>
            <div className="space-y-2"><Skeleton className="h-3 w-1/2" /><Skeleton className="h-5 w-3/4" /></div>
          </div>
          <Skeleton className="ml-auto mt-4 h-8 w-20" />
        </article>
      ))}
    </div>
  );
}