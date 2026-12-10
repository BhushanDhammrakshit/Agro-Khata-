import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { RetailSectionTabs } from "@/components/RetailSectionTabs";
import { InvoiceMobileCardSkeleton } from "@/components/InvoiceMobileCard";
import { TableDataLoading } from "@/components/ui/TableDataLoading";
import { tableWrapClass } from "@/components/ui/styles";

export default function Loading() {
  return (
    <AppShell
      title="Invoices"
      actions={
        <Link href="/purchase-invoices/new" className="inline-flex items-center gap-2 rounded-none border border-[var(--color-accent)] bg-[var(--color-accent)] px-4 py-2 text-sm font-bold text-[#1E1F2B] hover:bg-[var(--color-accent-dark)] dark:border-[var(--color-accent-dark-theme)] dark:bg-[var(--color-accent-dark-theme)] dark:text-[#1E1F2B]">
          + New invoice
        </Link>
      }
    >
      <RetailSectionTabs section="invoices" />
      <div className="sm:hidden"><InvoiceMobileCardSkeleton count={10} /></div>
      <div className={`${tableWrapClass} hidden sm:block`}><TableDataLoading columns={8} rows={10} /></div>
    </AppShell>
  );
}
