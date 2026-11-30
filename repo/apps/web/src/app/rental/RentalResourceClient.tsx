"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { inputClass, tableWrapClass, tdClass, thClass } from "@/components/ui/styles";
import {
  api,
  ApiError,
  Driver,
  DriverPayout,
  RentalMaintenance,
  RentalExpense,
  RentalRenter,
  RentalTrip,
  Vehicle,
} from "@/lib/api";

type Resource = "renters" | "trips" | "maintenance" | "expenses" | "driver-payouts";
type Field = { key: string; label: string; type?: string; options?: [string, string][]; required?: boolean; multiple?: boolean };

const configs: Record<Resource, { title: string; fields: Field[] }> = {
  renters: {
    title: "Renters",
    fields: [
      { key: "name", label: "Renter name", required: true },
      { key: "phone", label: "Phone" },
      { key: "alternatePhone", label: "Alternate phone" },
      { key: "address", label: "Address" },
      { key: "renterType", label: "Type", options: [["individual", "Individual"], ["company", "Company"]] },
      { key: "notes", label: "Notes" },
    ],
  },
  trips: {
    title: "Trips",
    fields: [
      { key: "renterId", label: "Renter", options: [] , required: true },
      { key: "vehicleId", label: "Vehicle", options: [], required: true },
      { key: "driverId", label: "Driver", options: [] },
      { key: "pickupLocation", label: "Pickup location" },
      { key: "destination", label: "Destination" },
      { key: "startsAt", label: "Start date and time", type: "datetime-local", required: true },
      { key: "expectedEndAt", label: "Expected end", type: "datetime-local", required: true },
      { key: "pricingType", label: "Pricing type", options: [["per_day", "Per day"], ["per_km", "Per km"], ["per_hour", "Per hour"], ["fixed_package", "Fixed package"]] },
      { key: "rate", label: "Rate (₹)", type: "number", required: true },
      { key: "advanceReceived", label: "Advance received (₹)", type: "number" },
      { key: "securityDeposit", label: "Security deposit (₹)", type: "number" },
      { key: "notes", label: "Trip notes" },
    ],
  },
  maintenance: {
    title: "Maintenance",
    fields: [
      { key: "vehicleId", label: "Vehicle", options: [], required: true },
      { key: "maintenanceType", label: "Type", options: [["service", "Service"], ["repair", "Repair"], ["tyres", "Tyres"], ["battery", "Battery"], ["other", "Other"]] },
      { key: "maintenanceDate", label: "Date", type: "date", required: true },
      { key: "cost", label: "Cost (₹)", type: "number", required: true },
      { key: "description", label: "Description" },
      { key: "nextServiceDate", label: "Next service date", type: "date" },
      { key: "status", label: "Status", options: [["completed", "Completed"], ["in_progress", "In progress"]] },
    ],
  },
  "driver-payouts": {
    title: "Driver Payouts",
    fields: [
      { key: "driverId", label: "Driver", options: [], required: true },
      { key: "periodFrom", label: "Period from", type: "date", required: true },
      { key: "periodTo", label: "Period to", type: "date", required: true },
      { key: "basePay", label: "Base pay (₹)", type: "number" },
      { key: "tripAllowances", label: "Trip allowances (₹)", type: "number" },
      { key: "advancesDeducted", label: "Advances deducted (₹)", type: "number" },
      { key: "netPaid", label: "Net paid (₹)", type: "number", required: true },
      { key: "tripIds", label: "Trips driven", options: [], multiple: true },
      { key: "paymentDate", label: "Payment date", type: "date", required: true },
      { key: "paymentMode", label: "Payment mode", options: [["cash", "Cash"], ["upi", "UPI"], ["bank_transfer", "Bank transfer"], ["cheque", "Cheque"]] },
    ],
  },
  expenses: {
    title: "Expenses & Maintenance",
    fields: [
      { key: "expenseType", label: "Expense type", options: [["general", "General"], ["trip", "Trip expense"]] },
      { key: "tripId", label: "Trip", options: [] },
      { key: "vehicleId", label: "Vehicle", options: [] },
      { key: "expenseDate", label: "Date", type: "date", required: true },
      { key: "category", label: "Category", required: true },
      { key: "amount", label: "Amount (₹)", type: "number", required: true },
      { key: "paidBy", label: "Paid by", options: [["owner", "Business"], ["driver", "Driver"], ["renter", "Renter"]] },
      { key: "paymentMode", label: "Payment mode", options: [["cash", "Cash"], ["upi", "UPI"], ["bank_transfer", "Bank transfer"], ["card", "Card"], ["other", "Other"]] },
      { key: "notes", label: "Notes" },
    ],
  },
};

const initialForm: Record<Resource, Record<string, string>> = {
  renters: { name: "", phone: "", alternatePhone: "", address: "", renterType: "individual", notes: "" },
  trips: { renterId: "", vehicleId: "", driverId: "", selfDrive: "", pickupLocation: "", destination: "", startsAt: "", expectedEndAt: "", pricingType: "per_day", rate: "", advanceReceived: "0", securityDeposit: "0", notes: "" },
  maintenance: { vehicleId: "", maintenanceType: "service", maintenanceDate: "", cost: "", description: "", nextServiceDate: "", status: "completed" },
  "driver-payouts": { driverId: "", tripIds: "", periodFrom: "", periodTo: "", basePay: "0", tripAllowances: "0", advancesDeducted: "0", netPaid: "", paymentDate: "", paymentMode: "cash" },
  expenses: { expenseType: "general", tripId: "", vehicleId: "", expenseDate: "", category: "", amount: "", paidBy: "owner", paymentMode: "cash", notes: "" },
};

function formatAmount(value?: string) {
  return `₹${Number(value ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function RentalResourceClient({ resource }: { resource: Resource }) {
  const [expenseSection, setExpenseSection] = useState<"expenses" | "maintenance">("expenses");
  const formResource = resource === "expenses" && expenseSection === "maintenance" ? "maintenance" : resource;
  const { title } = configs[resource];
  const formFields = configs[formResource].fields;
  const [form, setForm] = useState(initialForm[resource]);
  const [renters, setRenters] = useState<RentalRenter[]>([]);
  const [trips, setTrips] = useState<RentalTrip[]>([]);
  const [maintenance, setMaintenance] = useState<RentalMaintenance[]>([]);
  const [payouts, setPayouts] = useState<DriverPayout[]>([]);
  const [expenses, setExpenses] = useState<RentalExpense[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setError(null);
    try {
      if (resource === "renters") setRenters(await api.listRenters());
      if (resource === "trips") {
        const [r, v, d, t] = await Promise.all([api.listRenters(), api.listVehicles(), api.listDrivers(), api.listRentalTrips()]);
        setRenters(r);
        setVehicles(v.filter((x) => x.isActive));
        setDrivers(d.filter((x) => x.isActive));
        setTrips(t);
      }
      if (resource === "maintenance" || resource === "expenses") {
        const [v, m, t, e] = await Promise.all([
          api.listVehicles(),
          api.listRentalMaintenance(),
          api.listRentalTrips(),
          api.listRentalExpenses(),
        ]);
        setVehicles(v.filter((x) => x.isActive));
        setMaintenance(m);
        setTrips(t);
        setExpenses(e);
      }
      if (resource === "driver-payouts") {
        const [d, p, t] = await Promise.all([api.listDrivers(), api.listDriverPayouts(), api.listRentalTrips()]);
        setDrivers(d.filter((x) => x.isActive));
        setPayouts(p);
        setTrips(t);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : `Failed to load ${title.toLowerCase()}.`);
    } finally {
      setLoading(false);
    }
  }, [resource, title]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  function set(key: string, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function optionsFor(field: Field): [string, string][] {
    if (formResource === "trips" && field.key === "renterId") {
      return renters.map((r) => [r.id, `${r.name}${r.do_not_rent ? " (do not rent)" : ""}`]);
    }
    if ((formResource === "trips" || formResource === "maintenance" || formResource === "expenses") && field.key === "vehicleId") {
      return vehicles.map((v) => [v.id, `${v.vehicleNo}${v.name ? ` · ${v.name}` : ""}`]);
    }
    if ((formResource === "trips" && field.key === "driverId") || (formResource === "driver-payouts" && field.key === "driverId")) {
      return drivers.map((d) => [d.id, d.name]);
    }
    if (formResource === "driver-payouts" && field.key === "tripIds") {
      return trips.filter((t) => t.driver_id === form.driverId && t.status !== "cancelled")
        .map((t) => [t.id, `${t.trip_no} · ${t.renter_name}`]);
    }
    if (formResource === "expenses" && field.key === "tripId") {
      return trips.filter((t) => t.status !== "cancelled")
        .map((t) => [t.id, `${t.trip_no} · ${t.renter_name} · ${t.vehicle_no}`]);
    }
    return field.options ?? [];
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (formResource === "renters") {
        await api.createRenter({
          name: form.name,
          phone: form.phone || undefined,
          alternatePhone: form.alternatePhone || undefined,
          address: form.address || undefined,
          renterType: form.renterType as "individual" | "company",
          notes: form.notes || undefined,
          doNotRent: form.doNotRent === "true",
        });
      } else if (formResource === "trips") {
        const selectedRenter = renters.find((r) => r.id === form.renterId);
        if (selectedRenter?.do_not_rent && !window.confirm("This renter is marked do not rent. Book this trip anyway?")) {
          setSaving(false);
          return;
        }
        await api.createRentalTrip({
          renterId: form.renterId,
          vehicleId: form.vehicleId,
          driverId: form.driverId || undefined,
          selfDrive: form.selfDrive === "true",
          pickupLocation: form.pickupLocation || undefined,
          destination: form.destination || undefined,
          startsAt: form.startsAt,
          expectedEndAt: form.expectedEndAt,
          pricingType: form.pricingType,
          rate: form.rate,
          advanceReceived: form.advanceReceived,
          securityDeposit: form.securityDeposit,
          notes: form.notes || undefined,
        });
      } else if (formResource === "maintenance") {
        await api.createRentalMaintenance({
          vehicleId: form.vehicleId,
          maintenanceType: form.maintenanceType,
          maintenanceDate: form.maintenanceDate,
          cost: form.cost,
          description: form.description || undefined,
          status: form.status as "in_progress" | "completed",
          nextServiceDate: form.nextServiceDate || undefined,
        });
      } else if (formResource === "expenses") {
        await api.createRentalExpense({
          expenseType: form.expenseType as "trip" | "general",
          tripId: form.expenseType === "trip" ? form.tripId : undefined,
          vehicleId: form.vehicleId || undefined,
          expenseDate: form.expenseDate,
          category: form.category,
          amount: form.amount,
          paidBy: form.paidBy as "owner" | "driver" | "renter",
          paymentMode: form.paymentMode,
          notes: form.notes || undefined,
        });
      } else {
        await api.createDriverPayout({
          driverId: form.driverId,
          tripIds: form.tripIds ? form.tripIds.split(",") : [],
          periodFrom: form.periodFrom,
          periodTo: form.periodTo,
          basePay: form.basePay || "0",
          tripAllowances: form.tripAllowances || "0",
          advancesDeducted: form.advancesDeducted || "0",
          netPaid: form.netPaid,
          paymentDate: form.paymentDate,
          paymentMode: form.paymentMode,
        });
      }
      setForm(initialForm[formResource]);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : `Failed to save ${configs[formResource].title.toLowerCase()}.`);
    } finally {
      setSaving(false);
    }
  }

  async function updateTrip(trip: RentalTrip, status: "ongoing" | "completed" | "cancelled") {
    try {
      if (status === "completed") {
        const kmDriven = trip.pricing_type === "per_km" ? window.prompt("Enter kilometers driven:") : undefined;
        if (trip.pricing_type === "per_km" && kmDriven === null) return;
        if (trip.pricing_type === "per_km" && !kmDriven?.trim()) {
          setError("Enter kilometers driven to complete this trip.");
          return;
        }
        await api.updateRentalTripStatus(trip.id, {
          status,
          kmDriven: kmDriven || undefined,
          actualEndAt: new Date().toISOString(),
        });
      } else {
        await api.updateRentalTripStatus(trip.id, { status });
      }
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to update trip status.");
    }
  }

  return (
    <AppShell title={title}>
      <div className="flex flex-col gap-5">
        {resource === "expenses" && (
          <div className="flex gap-2 border-b border-slate-200">
            {(["expenses", "maintenance"] as const).map((section) => (
              <button key={section} type="button" onClick={() => {
                setExpenseSection(section);
                setForm(initialForm[section]);
              }} className={`border-b-2 px-3 py-2 text-sm font-medium ${expenseSection === section ? "border-emerald-600 text-emerald-700" : "border-transparent text-slate-500"}`}>
                {section === "expenses" ? "Expenses" : "Maintenance"}
              </button>
            ))}
          </div>
        )}
        <Card>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Add {formResource === "driver-payouts" ? "Payout" : formResource === "expenses" ? "Expense" : formResource === "maintenance" ? "Record" : formResource === "trips" ? "Trip" : "Renter"}</h2>
          <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {formFields.map((field) => (
              <label key={field.key} className="block text-sm font-medium text-slate-700">
                <span className="mb-1.5 block">{field.label}{field.required ? " *" : ""}</span>
                {field.options ? (
                  <select
                    required={field.required
                      || (formResource === "trips" && field.key === "driverId" && form.selfDrive !== "true")
                      || (formResource === "expenses" && field.key === "tripId" && form.expenseType === "trip")}
                    disabled={(formResource === "trips" && field.key === "driverId" && form.selfDrive === "true")
                      || (formResource === "expenses" && field.key === "tripId" && form.expenseType !== "trip")}
                    multiple={field.multiple}
                    value={field.multiple ? (form[field.key] || "").split(",").filter(Boolean) : form[field.key]}
                    onChange={(e) => {
                      if (field.multiple) {
                        set(field.key, Array.from(e.target.selectedOptions).map((option) => option.value).join(","));
                      } else {
                        set(field.key, e.target.value);
                        if (formResource === "driver-payouts" && field.key === "driverId") set("tripIds", "");
                      }
                    }} className={inputClass}>
                    {!field.multiple && <option value="">Select…</option>}
                    {optionsFor(field).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                ) : (
                  <input required={field.required} type={field.type ?? "text"} min={field.type === "number" ? "0" : undefined}
                    step={field.type === "number" ? "0.01" : undefined} value={form[field.key] ?? ""}
                    onChange={(e) => set(field.key, e.target.value)} className={inputClass} />
                )}
              </label>
            ))}
            {formResource === "trips" && (
              <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
                <input type="checkbox" checked={form.selfDrive === "true"} onChange={(e) => set("selfDrive", String(e.target.checked))} />
                Self-drive
              </label>
            )}
            {formResource === "renters" && (
              <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
                <input type="checkbox" checked={form.doNotRent === "true"} onChange={(e) => set("doNotRent", String(e.target.checked))} />
                Do not rent
              </label>
            )}
            <div className="flex items-end">
              <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
            </div>
          </form>
        </Card>

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {loading ? <p className="text-sm text-slate-500">Loading…</p> : (
          <div className={tableWrapClass}>
            {resource === "renters" && (
              <table className="w-full border-collapse text-sm">
                <thead><tr>{["Renter", "Phone", "Trips", "Outstanding", "Status"].map((x) => <th key={x} className={thClass}>{x}</th>)}</tr></thead>
                <tbody>{renters.map((r) => <tr key={r.id}>
                  <td className={tdClass}>{r.name}</td><td className={tdClass}>{r.phone ?? "—"}</td>
                  <td className={tdClass}>{r.total_trips}</td><td className={tdClass}>{formatAmount(r.outstanding_balance)}</td>
                  <td className={tdClass}><Badge tone={r.do_not_rent ? "red" : "green"}>{r.do_not_rent ? "Do not rent" : "Allowed"}</Badge></td>
                </tr>)}
                {!renters.length && <tr><td className={tdClass} colSpan={5}>No renters yet.</td></tr>}</tbody>
              </table>
            )}
            {resource === "trips" && (
              <table className="w-full border-collapse text-sm">
                <thead><tr>{["Trip", "Renter", "Vehicle", "Dates", "Status", "Balance", "Actions"].map((x) => <th key={x} className={thClass}>{x}</th>)}</tr></thead>
                <tbody>{trips.map((t) => <tr key={t.id}>
                  <td className={tdClass}>{t.trip_no}</td><td className={tdClass}>{t.renter_name}</td><td className={tdClass}>{t.vehicle_no}</td>
                  <td className={tdClass}>{new Date(t.starts_at).toLocaleDateString("en-IN")} – {new Date(t.expected_end_at).toLocaleDateString("en-IN")}</td>
                  <td className={tdClass}><Badge tone={t.status === "completed" ? "green" : t.status === "cancelled" ? "red" : "slate"}>{t.status}</Badge></td>
                  <td className={tdClass}>{formatAmount(t.balance_due)}</td><td className={tdClass}>
                    {t.status === "booked" && <button className="mr-2 text-emerald-700" onClick={() => updateTrip(t, "ongoing")}>Start</button>}
                    {t.status === "ongoing" && <button className="text-emerald-700" onClick={() => updateTrip(t, "completed")}>Complete</button>}
                  </td>
                </tr>)}
                {!trips.length && <tr><td className={tdClass} colSpan={7}>No trips yet.</td></tr>}</tbody>
              </table>
            )}
            {resource === "expenses" && expenseSection === "expenses" && (
              <table className="w-full border-collapse text-sm">
                <thead><tr>{["Date", "Category", "Trip", "Vehicle", "Amount", "Paid by", "Notes"].map((x) => <th key={x} className={thClass}>{x}</th>)}</tr></thead>
                <tbody>{expenses.map((e) => <tr key={e.id}>
                  <td className={tdClass}>{e.expense_date}</td><td className={tdClass}>{e.category}</td>
                  <td className={tdClass}>{e.trip_no ?? "—"}</td><td className={tdClass}>{e.vehicle_no ?? "—"}</td>
                  <td className={tdClass}>{formatAmount(e.amount)}</td><td className={tdClass}>{e.paid_by}</td>
                  <td className={tdClass}>{e.notes ?? "—"}</td>
                </tr>)}
                {!expenses.length && <tr><td className={tdClass} colSpan={7}>No expenses yet.</td></tr>}</tbody>
              </table>
            )}
            {(resource === "maintenance" || (resource === "expenses" && expenseSection === "maintenance")) && (
              <table className="w-full border-collapse text-sm">
                <thead><tr>{["Vehicle", "Type", "Date", "Cost", "Status", "Description", "Action"].map((x) => <th key={x} className={thClass}>{x}</th>)}</tr></thead>
                <tbody>{maintenance.map((m) => <tr key={m.id}><td className={tdClass}>{m.vehicle_no}</td><td className={tdClass}>{m.maintenance_type}</td><td className={tdClass}>{m.maintenance_date}</td><td className={tdClass}>{formatAmount(m.cost)}</td><td className={tdClass}>{m.status}</td><td className={tdClass}>{m.description ?? "—"}</td>
                  <td className={tdClass}>{m.status === "in_progress" && <button className="text-emerald-700" onClick={async () => {
                    try {
                      await api.updateRentalMaintenanceStatus(m.id, "completed");
                      await load();
                    } catch (e) {
                      setError(e instanceof ApiError ? e.message : "Failed to complete maintenance.");
                    }
                  }}>Mark complete</button>}</td>
                </tr>)}
                {!maintenance.length && <tr><td className={tdClass} colSpan={7}>No maintenance records yet.</td></tr>}</tbody>
              </table>
            )}
            {resource === "driver-payouts" && (
              <table className="w-full border-collapse text-sm">
                <thead><tr>{["Driver", "Trips", "Period", "Base pay", "Allowances", "Advances", "Net paid", "Date", "Mode"].map((x) => <th key={x} className={thClass}>{x}</th>)}</tr></thead>
                <tbody>{payouts.map((p) => <tr key={p.id}><td className={tdClass}>{p.driver_name}</td><td className={tdClass}>{p.trip_numbers?.join(", ") || "—"}</td><td className={tdClass}>{p.period_from} – {p.period_to}</td><td className={tdClass}>{formatAmount(p.base_pay)}</td><td className={tdClass}>{formatAmount(p.trip_allowances)}</td><td className={tdClass}>{formatAmount(p.advances_deducted)}</td><td className={tdClass}>{formatAmount(p.net_paid)}</td><td className={tdClass}>{p.payment_date}</td><td className={tdClass}>{p.payment_mode}</td></tr>)}
                {!payouts.length && <tr><td className={tdClass} colSpan={9}>No payouts yet.</td></tr>}</tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
