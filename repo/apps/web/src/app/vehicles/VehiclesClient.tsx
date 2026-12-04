"use client";

import React, { useRef, useState } from "react";
import { api, ApiError, Expense, PaymentMode, Vehicle } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { RentalSectionTabs } from "@/components/RentalSectionTabs";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ActionsMenu, ActionsMenuItem } from "@/components/ui/ActionsMenu";
import { EditIcon, DeleteIcon, ListIcon, RestoreIcon } from "@/components/ui/icons";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { AutocompleteInput } from "@/components/ui/AutocompleteInput";
import { DatePicker } from "@/components/ui/DatePicker";
import { inputClass, tableWrapClass, tdClass, thClass } from "@/components/ui/styles";
import { formatINR } from "@/lib/currency";
import { useAppUser } from "@/lib/AppUserContext";
import { EXPENSE_CATEGORIES } from "@/lib/expense-categories";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function emptyExpenseForm() {
  return { category: "", description: "", amount: "", expenseDate: todayIso(), paymentMode: "cash" as PaymentMode };
}

function VehicleExpensesPanel({ vehicleId }: { vehicleId: string }) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyExpenseForm);
  const [formOpen, setFormOpen] = useState(false);
  const loaded = useRef(false);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState(false);

  if (!loaded.current) {
    loaded.current = true;
    api.listExpenses(vehicleId).then(setExpenses).catch(() => setError("Failed to load expenses.")).finally(() => setLoading(false));
    api.listExpenses().then((all) => setCategories(Array.from(new Set(all.map((e) => e.category))).sort())).catch(() => null);
  }

  function reload() {
    api.listExpenses(vehicleId).then(setExpenses).catch(() => setError("Failed to load expenses."));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.category) {
      setError("Please select an expense category.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await api.createExpense({
        category: form.category,
        description: form.description || undefined,
        amount: parseFloat(form.amount),
        expenseDate: form.expenseDate,
        paymentMode: form.paymentMode,
        vehicleId,
      });
      setForm(emptyExpenseForm());
      reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to add expense.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteExpense() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteExpense(deleteTarget.id);
      setDeleteTarget(null);
      reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete expense.");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <button
        type="button"
        aria-expanded={formOpen}
        onClick={() => setFormOpen((open) => !open)}
        className="flex w-full items-center justify-between text-left text-xs font-semibold uppercase tracking-wide text-slate-500 sm:cursor-default"
      >
        <span>Add Vehicle Expense</span>
        <svg className={`h-4 w-4 text-emerald-600 transition-transform sm:hidden ${formOpen ? "rotate-45" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path strokeLinecap="round" d="M12 5v14M5 12h14" /></svg>
      </button>
      <div className={`grid overflow-hidden transition-[grid-template-rows] duration-[375ms] ease-in-out sm:grid-rows-[1fr] ${formOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
      <div className="min-h-0">
      <form onSubmit={handleSubmit} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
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
        <input placeholder="Description" value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className={inputClass} />
        <input required type="number" step="0.01" placeholder="Amount" value={form.amount}
          onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} className={inputClass} />
        <DatePicker required value={form.expenseDate} onChange={(v) => setForm((f) => ({ ...f, expenseDate: v }))} />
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
        <div className="col-span-full flex justify-end">
          <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Add Expense"}</Button>
        </div>
      </form>
      </div>
      </div>

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      <div className="mt-4 space-y-3 sm:hidden">
        {loading && <p className="text-sm text-slate-500">Loading…</p>}
        {!loading && expenses.length === 0 && <p className="text-sm text-slate-500">No expenses logged for this vehicle yet.</p>}
        {expenses.map((expense) => (
          <article key={expense.id} className="rounded-lg border border-slate-200 bg-white p-3">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-xs text-slate-500">{expense.expenseDate.slice(0, 10)}</p><p className="mt-0.5 font-semibold text-slate-900">{expense.category}</p></div>
              <p className="shrink-0 font-semibold text-slate-900">{formatINR(expense.amount)}</p>
            </div>
            <p className="mt-2 break-words text-sm text-slate-600">{expense.description ?? "—"}</p>
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
              <span className="text-xs capitalize text-slate-500">{expense.paymentMode.replace(/_/g, " ")}</span>
              <button type="button" onClick={() => setDeleteTarget(expense)} className="text-sm font-medium text-red-600 hover:underline">Delete</button>
            </div>
          </article>
        ))}
      </div>
      <div className="mt-4 hidden overflow-x-auto sm:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className={thClass}>Date</th>
              <th className={thClass}>Category</th>
              <th className={thClass}>Description</th>
              <th className={thClass}>Amount</th>
              <th className={thClass}>Mode</th>
              <th className={thClass}></th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={6} className={tdClass + " text-center text-slate-400"}>Loading…</td></tr>}
            {!loading && expenses.length === 0 && (
              <tr><td colSpan={6} className={tdClass + " text-center text-slate-400"}>No expenses logged for this vehicle yet.</td></tr>
            )}
            {expenses.map((e) => (
              <tr key={e.id} className="hover:bg-white">
                <td className={tdClass}>{e.expenseDate.slice(0, 10)}</td>
                <td className={tdClass}>{e.category}</td>
                <td className={tdClass}>{e.description ?? "—"}</td>
                <td className={tdClass}>{formatINR(e.amount)}</td>
                <td className={tdClass}>{e.paymentMode}</td>
                <td className={tdClass}>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(e)}
                    className="text-sm font-medium text-red-600 hover:underline"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete expense?"
        message={`This will permanently delete this ${deleteTarget?.category} expense of ${deleteTarget ? formatINR(deleteTarget.amount) : ""}.`}
        confirmLabel="Delete"
        danger
        busy={deleting}
        onConfirm={handleDeleteExpense}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function RentalVehicleExpensesPanel({ vehicleId }: { vehicleId: string }) {
  const [expenses, setExpenses] = useState<Awaited<ReturnType<typeof api.listRentalExpenses>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    api.listRentalExpenses({ vehicleId })
      .then(setExpenses)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load vehicle expenses."))
      .finally(() => setLoading(false));
  }, [vehicleId]);

  return (
    <div className="mt-4 rounded-lg border border-slate-200 bg-white p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Vehicle expense history</h3>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      {loading ? <p className="mt-3 text-sm text-slate-500">Loading expenses…</p> : (
        <>
        <div className="mt-3 space-y-3 sm:hidden">
          {expenses.map((expense) => (
            <article key={expense.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-start justify-between gap-3">
                <div><p className="text-xs text-slate-500">{expense.expense_date.slice(0, 10)}</p><p className="mt-0.5 font-semibold text-slate-900">{expense.category}</p></div>
                <p className="shrink-0 font-semibold text-slate-900">{formatINR(expense.amount)}</p>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div><p className="text-xs text-slate-500">Trip</p><p className="mt-1 text-slate-700">{expense.trip_no ?? "—"}</p></div>
                <div><p className="text-xs text-slate-500">Paid by</p><p className="mt-1 capitalize text-slate-700">{expense.paid_by === "owner" ? "Business" : expense.paid_by}</p></div>
                <div className="col-span-2"><p className="text-xs text-slate-500">Payment method</p><p className="mt-1 capitalize text-slate-700">{expense.payment_mode.replace(/_/g, " ")}</p></div>
              </div>
            </article>
          ))}
          {!expenses.length && <p className="text-sm text-slate-500">No expenses linked to this vehicle.</p>}
        </div>
        <div className="mt-3 hidden overflow-x-auto sm:block">
          <table className="w-full border-collapse text-sm">
            <thead><tr>
              {["Date", "Category", "Trip", "Paid by", "Payment method", "Amount"].map((heading) => <th key={heading} className={thClass}>{heading}</th>)}
            </tr></thead>
            <tbody>
              {expenses.map((expense) => (
                <tr key={expense.id}>
                  <td className={tdClass}>{expense.expense_date.slice(0, 10)}</td>
                  <td className={tdClass}>{expense.category}</td>
                  <td className={tdClass}>{expense.trip_no ?? "—"}</td>
                  <td className={tdClass}>{expense.paid_by === "owner" ? "Business" : expense.paid_by}</td>
                  <td className={tdClass}>{expense.payment_mode}</td>
                  <td className={tdClass}>{formatINR(expense.amount)}</td>
                </tr>
              ))}
              {!expenses.length && <tr><td className={tdClass} colSpan={6}>No expenses linked to this vehicle.</td></tr>}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}

export function VehiclesClient({ initialVehicles }: { initialVehicles: Vehicle[] }) {
  const { me } = useAppUser();
  const rentalBusiness = me?.businessType === "vehicle_rental";
  const [vehicles, setVehicles] = useState<Vehicle[]>(initialVehicles);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState({ vehicleNo: "", name: "", loadCapacity: "" });
  const [expandedVehicleId, setExpandedVehicleId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);
  const [deleting, setDeleting] = useState(false);

  React.useEffect(() => {
    if (me) api.cacheRentalRecords(me.tenantId, "vehicles", initialVehicles);
  }, [initialVehicles, me]);

  function toggleExpenses(vehicleId: string) {
    setExpandedVehicleId((current) => (current === vehicleId ? null : vehicleId));
  }

  function load() {
    api.listVehicles().then(setVehicles)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load vehicles."));
  }

  function resetForm() {
    setForm({ vehicleNo: "", name: "", loadCapacity: "" });
    setEditingId(null);
  }

  function beginEdit(vehicle: Vehicle) {
    setForm({ vehicleNo: vehicle.vehicleNo, name: vehicle.name ?? "", loadCapacity: vehicle.loadCapacity ?? "" });
    setEditingId(vehicle.id);
    setFormOpen(true);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const dto = {
        vehicleNo: form.vehicleNo,
        name: form.name || undefined,
        loadCapacity: form.loadCapacity || undefined,
      };
      if (editingId) await api.updateVehicle(editingId, dto);
      else await api.createVehicle(dto);
      resetForm();
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `Failed to ${editingId ? "update" : "add"} vehicle.`);
    } finally {
      setCreating(false);
    }
  }

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteVehicle(deleteTarget.id);
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `Failed to ${deleteTarget.canDelete ? "delete" : "deactivate"} vehicle.`);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  async function handleReactivate(vehicle: Vehicle) {
    try {
      await api.reactivateVehicle(vehicle.id);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to reactivate vehicle.");
    }
  }

  function menuItems(vehicle: Vehicle): ActionsMenuItem[] {
    return [
      { key: "edit", label: "Edit", icon: EditIcon, onClick: () => beginEdit(vehicle) },
      { key: "expenses", label: expandedVehicleId === vehicle.id ? "Hide details" : rentalBusiness ? "Details" : "Expenses", icon: ListIcon, onClick: () => toggleExpenses(vehicle.id) },
      vehicle.isActive
        ? { key: "deactivate", label: vehicle.canDelete ? "Delete" : "Deactivate", icon: DeleteIcon, tone: "danger", onClick: () => setDeleteTarget(vehicle) }
        : { key: "reactivate", label: "Reactivate", icon: RestoreIcon, onClick: () => handleReactivate(vehicle) },
    ];
  }

  return (
    <AppShell title={rentalBusiness ? "Fleet" : "Vehicles"}>
      <div className="flex flex-col gap-6">
        {rentalBusiness && <RentalSectionTabs section="fleet" active="vehicles" />}
        <Card>
          <button
            type="button"
            onClick={() => setFormOpen((o) => !o)}
            className="flex w-full cursor-pointer items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500 sm:cursor-default"
          >
            <span>{editingId ? "Edit Vehicle" : "Add Vehicle"}</span>
            <svg className={`h-4 w-4 text-emerald-600 transition-transform sm:hidden ${formOpen ? "rotate-45" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" d="M12 5v14M5 12h14"/></svg>
          </button>
          <div
            ref={formRef}
            className={`grid overflow-hidden transition-[grid-template-rows] duration-[375ms] ease-in-out sm:grid-rows-[1fr] ${formOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
          >
          <div className="min-h-0">
          <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Vehicle Number *</label>
              <input required value={form.vehicleNo} onChange={(e) => set("vehicleNo", e.target.value)}
                placeholder="MH-12 AB 1234" className={inputClass} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Vehicle Name / Type</label>
              <input value={form.name} onChange={(e) => set("name", e.target.value)}
                placeholder="e.g. Tata 407, Tempo" className={inputClass} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Load Capacity</label>
              <input value={form.loadCapacity} onChange={(e) => set("loadCapacity", e.target.value)}
                placeholder="e.g. 2 Ton, 1500 Kg" className={inputClass} />
            </div>
            <div className="flex items-end justify-end gap-2 sm:col-span-2 lg:col-span-1">
              {editingId && <Button type="button" variant="secondary" onClick={resetForm}>Cancel</Button>}
              <Button type="submit" disabled={creating} className="whitespace-nowrap">
                {creating ? "Saving…" : editingId ? "Save Vehicle" : "Add Vehicle"}
              </Button>
            </div>
          </form>
          </div>
          </div>
        </Card>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-col gap-3 sm:hidden">
          {vehicles.map((vehicle) => (
            <article key={vehicle.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400">Vehicle number</p>
                  <p className="mt-0.5 truncate text-lg font-semibold text-slate-900">{vehicle.vehicleNo}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge tone={vehicle.isActive ? "green" : "slate"}>{vehicle.isActive ? "Active" : "Inactive"}</Badge>
                  <ActionsMenu items={menuItems(vehicle)} />
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400">Name / type</p>
                  <p className="mt-1 truncate text-sm font-semibold text-slate-700">{vehicle.name ?? "—"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400">Load capacity</p>
                  <p className="mt-1 truncate text-sm font-semibold text-slate-700">{vehicle.loadCapacity ?? "—"}</p>
                </div>
              </div>
              <button type="button" onClick={() => toggleExpenses(vehicle.id)} className="mt-4 text-xs font-medium text-emerald-700 hover:underline">
                {expandedVehicleId === vehicle.id ? "Hide details" : rentalBusiness ? "View details" : "View expenses"}
              </button>
              {expandedVehicleId === vehicle.id && (
                <div className="mt-3">
                  {rentalBusiness
                  ? <RentalVehicleExpensesPanel vehicleId={vehicle.id} />
                    : <VehicleExpensesPanel vehicleId={vehicle.id} />}
                </div>
              )}
            </article>
          ))}
          {vehicles.length === 0 && <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No vehicles added yet.</p>}
        </div>

        <div className={`${tableWrapClass} hidden sm:block`}>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className={thClass}>Vehicle Number</th>
                <th className={thClass}>Name / Type</th>
                <th className={thClass}>Load Capacity</th>
                <th className={thClass}>Status</th>
                <th className={thClass}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {vehicles.length === 0 && (
                <tr><td colSpan={5} className={tdClass + " text-center text-slate-400"}>No vehicles added yet.</td></tr>
              )}
              {vehicles.map((v) => (
                <React.Fragment key={v.id}>
                  <tr className="hover:bg-slate-50">
                    <td className={tdClass + " font-medium"}>{v.vehicleNo}</td>
                    <td className={tdClass}>{v.name ?? "—"}</td>
                    <td className={tdClass}>{v.loadCapacity ?? "—"}</td>
                    <td className={tdClass}><Badge tone={v.isActive ? "green" : "slate"}>{v.isActive ? "Active" : "Inactive"}</Badge></td>
                    <td className={tdClass}>
                      <ActionsMenu items={menuItems(v)} />
                    </td>
                  </tr>
                  {expandedVehicleId === v.id && (
                    <tr>
                      <td colSpan={5} className="bg-slate-50 p-4">
                        {rentalBusiness
                          ? <RentalVehicleExpensesPanel vehicleId={v.id} />
                          : <VehicleExpensesPanel vehicleId={v.id} />}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title={deleteTarget?.canDelete ? "Delete vehicle?" : "Deactivate vehicle?"}
        message={deleteTarget?.canDelete
          ? `This will permanently delete "${deleteTarget?.vehicleNo}". This cannot be undone.`
          : `"${deleteTarget?.vehicleNo}" is used on past expenses or invoices, so it will be deactivated instead — hidden from new invoices/expenses, but kept in history.`}
        confirmLabel={deleteTarget?.canDelete ? "Delete" : "Deactivate"}
        danger
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
