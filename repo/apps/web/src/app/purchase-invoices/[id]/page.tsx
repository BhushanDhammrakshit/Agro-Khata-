"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError, CreatePaymentDto, Invoice, PaymentMode } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/Card";
import { PageLoading } from "@/components/ui/PageLoading";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { inputClass, tdClass, thClass } from "@/components/ui/styles";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { DatePicker } from "@/components/ui/DatePicker";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}
import { INVOICE_STATUS_TONE, formatStatusLabel } from "@/lib/status";
import { BillPrintModal } from "./BillPrintModal";
import { downloadInvoicePdf, prefetchInvoicePdf, shareInvoicePdf } from "@/lib/invoice-pdf";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

function inr(value: string | number) {
  const n = typeof value === "string" ? parseFloat(value) : value;
  return isNaN(n) ? "₹0.00" : `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function DetailBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-slate-400">{title}</p>
      <dl className="flex flex-col gap-1.5">{children}</dl>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-900">{value}</dd>
    </div>
  );
}

export default function PurchaseInvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [showBill, setShowBill] = useState(false);
  const [payment, setPayment] = useState({ amount: "", paidDate: todayIso(), paymentMode: "cash" as PaymentMode, referenceNo: "" });

  function load() {
    api.getPurchaseInvoice(id).then(setInvoice).catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load invoice."));
  }

  useEffect(load, [id]);

  // Warm the PDF cache as soon as the page loads (not just on hover/touch of the Share button) so
  // navigator.share() can fire near-instantly on click instead of racing the browser's transient
  // user-activation window against a slow PDF render — see kag-mall-web-notes.md.
  useEffect(() => { prefetchInvoicePdf("purchase", id); }, [id]);

  async function handleSend() {
    setBusy(true);
    setError(null);
    try {
      await api.sendPurchaseInvoice(id);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to mark as sent.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    setError(null);
    try {
      await api.deletePurchaseInvoice(id);
      router.push("/purchase-invoices");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete invoice.");
      setDeleting(false);
      setConfirmingDelete(false);
    }
  }

  async function handlePayment(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const dto: CreatePaymentDto = {
        amount: parseFloat(payment.amount),
        paidDate: payment.paidDate,
        paymentMode: payment.paymentMode,
        referenceNo: payment.referenceNo || undefined,
      };
      await api.addPurchaseInvoicePayment(id, dto);
      setPayment({ amount: "", paidDate: todayIso(), paymentMode: "cash", referenceNo: "" });
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to record payment.");
    } finally {
      setBusy(false);
    }
  }

  if (!invoice) {
    return (
      <AppShell title="Purchase Invoice">
        {error ? <p className="text-sm text-red-600">{error}</p> : <PageLoading variant="invoice" />}
      </AppShell>
    );
  }

  return (
    <AppShell
      title={invoice.invoiceNo}
      actions={<Badge tone={INVOICE_STATUS_TONE[invoice.status]}>{formatStatusLabel(invoice.status)}</Badge>}
    >
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <Link href="/purchase-invoices" className="text-sm font-medium text-slate-600 hover:text-slate-900">← Purchase Invoices</Link>

        <div className="flex justify-end gap-2 print:hidden">
          {invoice.status !== "paid" && invoice.status !== "cancelled" && (
            <Link href={`/purchase-invoices/${invoice.id}/edit`}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              ✏️ Edit
            </Link>
          )}
          {invoice.status !== "paid" && (
            <button onClick={() => setConfirmingDelete(true)} disabled={deleting} aria-busy={deleting}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60">
              🗑 {deleting ? "Deleting…" : "Delete"}
            </button>
          )}
          <button onClick={() => setShowBill(true)}
            className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            🖨 Print Invoice
          </button>
          <button
            onClick={async () => {
              try {
                setDownloading(true);
                await downloadInvoicePdf("purchase", invoice.id);
              } catch {
                // Ignore failures to preserve existing UX.
              } finally {
                setDownloading(false);
              }
            }}
            disabled={downloading}
            aria-busy={downloading}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60">
            {downloading ? (
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 animate-spin" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="9" opacity="0.25" />
                <path strokeLinecap="round" d="M21 12a9 9 0 0 0-9-9" />
              </svg>
            ) : (
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
              </svg>
            )}
            {downloading ? "Preparing PDF..." : "Download PDF"}
          </button>
          <button
            onClick={async () => {
              try {
                setSharing(true);
                await shareInvoicePdf("purchase", invoice.id);
              } catch {
                // Ignore failures to preserve existing UX.
              } finally {
                setSharing(false);
              }
            }}
            onMouseEnter={() => prefetchInvoicePdf("purchase", invoice.id)}
            onFocus={() => prefetchInvoicePdf("purchase", invoice.id)}
            onTouchStart={() => prefetchInvoicePdf("purchase", invoice.id)}
            disabled={sharing}
            aria-busy={sharing}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
            {sharing ? (
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 animate-spin" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="9" opacity="0.25" />
                <path strokeLinecap="round" d="M21 12a9 9 0 0 0-9-9" />
              </svg>
            ) : (
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="m3 3 18 9-18 9 4-9-4-9Zm0 9h9" />
              </svg>
            )}
            {sharing ? "Preparing PDF..." : "Share PDF"}
          </button>
        </div>

        {showBill && <BillPrintModal invoiceId={invoice.id} onClose={() => setShowBill(false)} />}

        <ConfirmDialog
          open={confirmingDelete}
          title="Delete invoice"
          message={`Delete invoice ${invoice.invoiceNo}? This cannot be undone.`}
          confirmLabel="Delete"
          danger
          busy={deleting}
          onConfirm={handleDelete}
          onCancel={() => setConfirmingDelete(false)}
        />

        {error && <p className="text-sm text-red-600">{error}</p>}

        {/* Invoice document (on-screen view only — the Print/Download PDF modal below always renders the light print layout) */}
        <Card className="overflow-hidden !p-0">
          {/* Header band */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-gradient-to-r from-emerald-50 to-slate-50 px-6 py-5 dark:border-slate-700 dark:from-emerald-950/30 dark:to-transparent">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">Purchase Invoice</p>
              <h2 className="mt-0.5 text-2xl font-bold text-slate-900">{invoice.invoiceNo}</h2>
              <p className="mt-1 text-sm text-slate-500">
                Dated {invoice.invoiceDate}
                {invoice.dueDate && <> · Due {invoice.dueDate}</>}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">Amount Due</p>
              <p className={`text-2xl font-bold ${parseFloat(invoice.balanceAmount) > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                {inr(invoice.balanceAmount)}
              </p>
              <Badge tone={INVOICE_STATUS_TONE[invoice.status]}>{formatStatusLabel(invoice.status)}</Badge>
            </div>
          </div>

          {/* Detail sections */}
          <div className="grid gap-6 px-6 py-5 sm:grid-cols-2 lg:grid-cols-3">
            <DetailBlock title="Invoice">
              <DetailRow label="Invoice date" value={invoice.invoiceDate} />
              {invoice.dueDate && <DetailRow label="Due date" value={invoice.dueDate} />}
              <DetailRow label="GST invoice" value={invoice.isGstInvoice ? "Yes" : "No"} />
            </DetailBlock>

            {(invoice.poNo || invoice.poDate || invoice.asnNo) && (
              <DetailBlock title="Purchase order">
                {invoice.poNo && <DetailRow label="PO number" value={invoice.poNo} />}
                {invoice.poDate && <DetailRow label="PO date" value={invoice.poDate} />}
                {invoice.asnNo && <DetailRow label="ASN no." value={invoice.asnNo} />}
              </DetailBlock>
            )}

            {(invoice.driverName || invoice.vehicleNo) && (
              <DetailBlock title="Dispatch">
                {invoice.driverName && <DetailRow label="Driver" value={invoice.driverName} />}
                {invoice.vehicleNo && <DetailRow label="Vehicle no." value={invoice.vehicleNo} />}
              </DetailBlock>
            )}
          </div>

          {/* Line items */}
          <div className="overflow-x-auto border-t border-slate-200">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className={`${thClass} w-10 text-center`}>#</th>
                  <th className={thClass}>Item</th>
                  <th className={thClass}>UOM</th>
                  <th className={`${thClass} text-right`}>Qty</th>
                  <th className={`${thClass} text-right`}>Rate</th>
                  {invoice.isGstInvoice && <th className={`${thClass} text-right`}>GST %</th>}
                  <th className={`${thClass} text-right`}>Line Total</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items?.map((item, i) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className={`${tdClass} text-center text-slate-400`}>{i + 1}</td>
                    <td className={`${tdClass} font-medium text-slate-900`}>{item.itemName}</td>
                    <td className={tdClass}>{item.uom}</td>
                    <td className={`${tdClass} text-right tabular-nums`}>{item.qty}</td>
                    <td className={`${tdClass} text-right tabular-nums`}>{inr(item.rate)}</td>
                    {invoice.isGstInvoice && <td className={`${tdClass} text-right tabular-nums`}>{item.gstRate}%</td>}
                    <td className={`${tdClass} text-right font-medium tabular-nums text-slate-900`}>{inr(item.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals summary */}
          <div className="flex flex-col items-end gap-1.5 border-t border-slate-200 bg-slate-50 px-6 py-5 text-sm">
            <div className="flex w-full max-w-xs justify-between text-slate-600">
              <span>Sub total</span><span className="tabular-nums">{inr(invoice.subTotal)}</span>
            </div>
            {invoice.isGstInvoice && (
              <>
                {parseFloat(invoice.igstAmount) > 0 ? (
                  <div className="flex w-full max-w-xs justify-between text-slate-600">
                    <span>IGST</span><span className="tabular-nums">{inr(invoice.igstAmount)}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex w-full max-w-xs justify-between text-slate-600">
                      <span>CGST</span><span className="tabular-nums">{inr(invoice.cgstAmount)}</span>
                    </div>
                    <div className="flex w-full max-w-xs justify-between text-slate-600">
                      <span>SGST</span><span className="tabular-nums">{inr(invoice.sgstAmount)}</span>
                    </div>
                  </>
                )}
              </>
            )}
            <div className="my-1 w-full max-w-xs border-t border-slate-200" />
            <div className="flex w-full max-w-xs justify-between text-base font-bold text-slate-900">
              <span>Total</span><span className="tabular-nums">{inr(invoice.totalAmount)}</span>
            </div>
            <div className="flex w-full max-w-xs justify-between text-emerald-700 dark:text-emerald-400">
              <span>Paid</span><span className="tabular-nums">{inr(invoice.paidAmount)}</span>
            </div>
            <div className="flex w-full max-w-xs justify-between font-semibold text-rose-600 dark:text-rose-400">
              <span>Balance</span><span className="tabular-nums">{inr(invoice.balanceAmount)}</span>
            </div>
          </div>
        </Card>

        {invoice.status === "draft" && <Button onClick={handleSend} disabled={busy} className="self-start">Mark as Sent</Button>}

        {invoice.status !== "draft" && invoice.status !== "cancelled" && (
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Record payment</h2>
            <form className="grid grid-cols-1 gap-3 sm:grid-cols-2" onSubmit={handlePayment}>
              <input required type="number" step="0.01" placeholder="Amount" value={payment.amount}
                onChange={(e) => setPayment((p) => ({ ...p, amount: e.target.value }))} className={inputClass} />
              <DatePicker required value={payment.paidDate}
                onChange={(v) => setPayment((p) => ({ ...p, paidDate: v }))} />
              <CustomSelect
                value={payment.paymentMode}
                onChange={(val) => setPayment((p) => ({ ...p, paymentMode: val as PaymentMode }))}
                options={[
                  { value: "cash", label: "Cash" },
                  { value: "bank_transfer", label: "Bank transfer" },
                  { value: "upi", label: "UPI" },
                  { value: "cheque", label: "Cheque" },
                  { value: "adjustment", label: "Adjustment / deduction (TDS, commission, discount, etc.)" },
                  { value: "other", label: "Other" },
                ]}
              />
              <input placeholder="Reference no (optional)" value={payment.referenceNo}
                onChange={(e) => setPayment((p) => ({ ...p, referenceNo: e.target.value }))} className={inputClass} />
              <Button type="submit" disabled={busy} className="sm:col-span-2">Record payment</Button>
            </form>

            {invoice.payments && invoice.payments.length > 0 && (
              <ul className="mt-4 flex flex-col gap-1 border-t border-slate-100 pt-4 text-sm text-slate-600">
                {invoice.payments.map((p) => (
                  <li key={p.id}>₹{p.amount} on {p.paidDate} via {p.paymentMode}</li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </AppShell>
  );
}
