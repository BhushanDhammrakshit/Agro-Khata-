"use client";

import { useRef, useState } from "react";
import { api, ApiError, Expense, PaymentMode } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { CardDataLoading } from "@/components/ui/CardDataLoading";
import { TableDataLoading } from "@/components/ui/TableDataLoading";
import { inputClass, tableWrapClass, tdClass, thClass } from "@/components/ui/styles";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ActionsMenu, ActionsMenuItem } from "@/components/ui/ActionsMenu";
import { EditIcon, DeleteIcon } from "@/components/ui/icons";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { DatePicker } from "@/components/ui/DatePicker";
import { formatCompactINR, formatINR } from "@/lib/currency";
import { EXPENSE_CATEGORIES } from "@/lib/expense-categories";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "2-digit" }).format(
    new Date(year, month - 1, day),
  );
}

function formatPaymentMode(value: PaymentMode) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

export function ExpensesClient({ initialExpenses }: { initialExpenses: Expense[] }) {
  const [expenses, setExpenses] = useState<Expense[]>(initialExpenses);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ category: "", description: "", amount: "", expenseDate: todayIso(), paymentMode: "cash" as PaymentMode });
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState(false);

  function load() {
    setLoading(true);
    api.listExpenses()
      .then(setExpenses)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load expenses."))
      .finally(() => setLoading(false));
  }

  function resetForm() {
    setForm({ category: "", description: "", amount: "", expenseDate: todayIso(), paymentMode: "cash" });
    setEditingId(null);
  }

  function beginEdit(expense: Expense) {
    setForm({
      category: expense.category,
      description: expense.description ?? "",
      amount: expense.amount,
      expenseDate: expense.expenseDate.slice(0, 10),
      paymentMode: expense.paymentMode,
    });
    setEditingId(expense.id);
    setFormOpen(true);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.category) {
      setError("Please select an expense category.");
      return;
    }
    setError(null);
    setCreating(true);
    try {
      const dto = {
        category: form.category,
        description: form.description || undefined,
        amount: parseFloat(form.amount),
        expenseDate: form.expenseDate,
        paymentMode: form.paymentMode,
      };
      if (editingId) await api.updateExpense(editingId, dto);
      else await api.createExpense(dto);
      resetForm();
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `Failed to ${editingId ? "update" : "create"} expense.`);
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteExpense(deleteTarget.id);
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete expense.");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  function menuItems(expense: Expense): ActionsMenuItem[] {
    return [
      { key: "edit", label: "Edit", icon: EditIcon, onClick: () => beginEdit(expense) },
      { key: "delete", label: "Delete", icon: DeleteIcon, tone: "danger", onClick: () => setDeleteTarget(expense) },
    ];
  }

  return (
    <AppShell title="Expenses">
      <div className="flex flex-col gap-6">
        <Card>
          <button
            type="button"
            onClick={() => setFormOpen((o) => !o)}
            className="flex w-full cursor-pointer items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500 sm:cursor-default"
          >
            <span>{editingId ? "Edit Expense" : "Add Expense"}</span>
            <svg className={`h-4 w-4 text-emerald-600 transition-transform sm:hidden ${formOpen ? "rotate-45" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" d="M12 5v14M5 12h14"/></svg>
          </button>
          <div
            ref={formRef}
            className={`grid overflow-hidden transition-[grid-template-rows] duration-[375ms] ease-in-out sm:grid-rows-[1fr] ${formOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
          >
          <div className="min-h-0">
          <form className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={handleSubmit}>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-700">Category</label>
              <CustomSelect
                value={form.category}
                onChange={(category) => setForm((f) => ({ ...f, category }))}
                placeholder="Select category"
                options={[
                  ...EXPENSE_CATEGORIES.map((category) => ({ value: category, label: category })),
                  ...(!EXPENSE_CATEGORIES.includes(form.category as (typeof EXPENSE_CATEGORIES)[number]) && form.category
                    ? [{ value: form.category, label: form.category }]
                    : []),
                ]}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-700">Description</label>
              <input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className={inputClass} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-700">Amount</label>
              <input required type="number" step="0.01" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} className={inputClass} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-700">Date</label>
              <DatePicker required value={form.expenseDate} onChange={(v) => setForm((f) => ({ ...f, expenseDate: v }))} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-700">Payment mode</label>
              <CustomSelect
                value={form.paymentMode}
                onChange={(val) => setForm((f) => ({ ...f, paymentMode: val as PaymentMode }))}
                options={[
                  { value: "cash", label: "Cash" },
                  { value: "bank_transfer", label: "Bank transfer" },
                  { value: "upi", label: "UPI" },
                  { value: "cheque", label: "Cheque" },
                  { value: "other", label: "Other" },
                ]}
              />
            </div>
            <div className="col-span-full flex items-end justify-end gap-2">
              {editingId && <Button type="button" variant="secondary" onClick={resetForm}>Cancel</Button>}
              <Button type="submit" disabled={creating} className="whitespace-nowrap">{creating ? "Saving…" : editingId ? "Save expense" : "Add expense"}</Button>
            </div>
          </form>
          </div>
          </div>
        </Card>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-col gap-3 sm:hidden">
          {loading ? <CardDataLoading /> : expenses.map((expense) => (
            <article key={expense.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400">Category</p>
                  <p className="mt-0.5 truncate text-lg font-semibold text-slate-900">{expense.category}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <p className="text-sm text-slate-400">{formatDate(expense.expenseDate)}</p>
                  <ActionsMenu items={menuItems(expense)} />
                </div>
              </div>
              <p className="mt-2 line-clamp-2 min-h-5 text-sm text-slate-500">{expense.description ?? "No description"}</p>
              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400">Amount</p>
                  <p className="mt-1 break-words text-base font-semibold text-slate-800" title={formatINR(expense.amount)}>{formatCompactINR(expense.amount)}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400">Payment mode</p>
                  <p className="mt-1 truncate text-sm font-semibold text-slate-700">{formatPaymentMode(expense.paymentMode)}</p>
                </div>
              </div>
            </article>
          ))}
          {!loading && expenses.length === 0 && <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No expenses yet.</p>}
        </div>

        <div className={`${tableWrapClass} hidden sm:block`}>
          {loading ? <TableDataLoading columns={6} /> : <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className={thClass}>Date</th>
                <th className={thClass}>Category</th>
                <th className={thClass}>Description</th>
                <th className={thClass}>Amount</th>
                <th className={thClass}>Mode</th>
                <th className={thClass}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className={tdClass}>{e.expenseDate}</td>
                  <td className={tdClass}>{e.category}</td>
                  <td className={tdClass}>{e.description ?? "—"}</td>
                  <td className={tdClass}>₹{e.amount}</td>
                  <td className={tdClass}>{e.paymentMode}</td>
                  <td className={tdClass}>
                    <ActionsMenu items={menuItems(e)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>}
          {!loading && expenses.length === 0 && <p className="p-4 text-sm text-slate-500">No expenses yet.</p>}
        </div>
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete expense?"
        message={`This will permanently delete this ${deleteTarget?.category} expense. This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
