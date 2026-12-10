"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, type InvoicePage } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { RetailSectionTabs } from "@/components/RetailSectionTabs";
import { InvoiceMobileCard, InvoiceMobileCardSkeleton } from "@/components/InvoiceMobileCard";
import { TableDataLoading } from "@/components/ui/TableDataLoading";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { linkClass, tableWrapClass, tdClass, thClass } from "@/components/ui/styles";
import { INVOICE_STATUS_TONE, formatStatusLabel } from "@/lib/status";
import { SalesInvoiceRowActions } from "./SalesInvoiceRowActions";

export default function SalesInvoicesPage() {
  const cachedPage = api.getCachedSalesInvoicePage(1);
  const [invoicePage, setInvoicePage] = useState<InvoicePage | null>(cachedPage);
  const [loading, setLoading] = useState(cachedPage === null);
  const [loadFailed, setLoadFailed] = useState(false);

  const invoices = invoicePage?.rows ?? [];
  const page = invoicePage?.page ?? 1;
  const total = invoicePage?.total ?? 0;
  const pageSize = invoicePage?.pageSize ?? 10;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    let active = true;
    if (invoicePage === null) {
      api.listSalesInvoicePage(1)
        .then((result) => {
          if (active) {
            setInvoicePage(result);
            setLoading(false);
          }
        })
        .catch(() => {
          if (active) {
            setLoadFailed(true);
            setLoading(false);
          }
        });
    }
    return () => { active = false; };
  }, [invoicePage]);

  function load(targetPage = page) {
    setLoading(true);
    setLoadFailed(false);
    api.listSalesInvoicePage(targetPage)
      .then(setInvoicePage)
      .catch(() => setLoadFailed(true))
      .finally(() => setLoading(false));
  }

  return (
    <AppShell
      title="Invoices"
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/reports/sales"
            className="inline-flex min-h-9 items-center justify-center whitespace-nowrap rounded-none border border-[var(--color-border)] bg-[var(--color-paper-light)] px-3 py-2 text-xs font-bold text-[var(--color-ink)] hover:bg-[var(--color-paper)] sm:min-h-10 sm:px-4 sm:text-sm"
          >
            Show reports
          </Link>
          <Link href="/sales-invoices/new" className="inline-flex items-center gap-2 rounded-none border border-[var(--color-accent)] bg-[var(--color-accent)] px-4 py-2 text-sm font-bold text-[#1E1F2B] hover:bg-[var(--color-accent-dark)] dark:border-[var(--color-accent-dark-theme)] dark:bg-[var(--color-accent-dark-theme)] dark:text-[#1E1F2B]">
            + New invoice
          </Link>
        </div>
      }
    >
      <RetailSectionTabs section="invoices" onNavigate={() => setLoading(true)} />
      <div className="flex flex-col gap-3 sm:hidden">
        {loading ? <InvoiceMobileCardSkeleton count={10} /> : invoices.map((inv) => (
          <InvoiceMobileCard
            key={inv.id}
            invoice={inv}
            href={`/sales-invoices/${inv.id}`}
            partyLabel="Customer"
            actions={<SalesInvoiceRowActions invoice={inv} compact onDeleted={load} />}
          />
        ))}
        {loadFailed && <p className="rounded-lg border border-red-200 bg-white p-4 text-sm text-red-700">Unable to load sales invoices. Check the API connection and database schema, then reload.</p>}
        {!loading && !loadFailed && invoices.length === 0 && <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No sales invoices yet.</p>}
      </div>

      <div className={`${tableWrapClass} hidden sm:block`}>
        {loading ? <TableDataLoading columns={8} rows={10} /> : (
          <>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className={thClass}>Invoice No</th>
                  <th className={thClass}>Customer</th>
                  <th className={thClass}>Date</th>
                  <th className={thClass}>Status</th>
                  <th className={thClass}>Total</th>
                  <th className={thClass}>Paid</th>
                  <th className={thClass}>Balance</th>
                  <th className={thClass}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className={tdClass}><Link href={`/sales-invoices/${inv.id}`} className={linkClass}>{inv.invoiceNo}</Link></td>
                    <td className={tdClass}>{inv.partyName}</td>
                    <td className={tdClass}>{inv.invoiceDate}</td>
                    <td className={tdClass}><Badge tone={INVOICE_STATUS_TONE[inv.status]}>{formatStatusLabel(inv.status)}</Badge></td>
                    <td className={tdClass}>₹{inv.totalAmount}</td>
                    <td className={tdClass}>₹{inv.paidAmount}</td>
                    <td className={tdClass}>₹{inv.balanceAmount}</td>
                    <td className={tdClass}><SalesInvoiceRowActions invoice={inv} onDeleted={load} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {loadFailed && <p className="p-4 text-sm text-red-700">Unable to load sales invoices. Check the API connection and database schema, then reload.</p>}
            {!loadFailed && invoices.length === 0 && <p className="p-4 text-sm text-slate-500">No sales invoices yet.</p>}
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          {loading ? "Loading sales invoices…" : total === 0 ? "No sales invoices" : `Showing ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} of ${total}`}
        </p>
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" disabled={page <= 1 || loading} onClick={() => load(page - 1)}>
            Previous
          </Button>
          <span className="text-sm text-slate-600">{loading ? "Loading…" : `Page ${page} of ${pageCount}`}</span>
          <Button type="button" variant="secondary" disabled={page >= pageCount || loading} onClick={() => load(page + 1)}>
            Next
          </Button>
        </div>
      </div>
    </AppShell>
  );
}
