"use client";

import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/Card";
import { DateRangeFilter } from "@/components/DateRangeFilter";
import { tableWrapClass, thClass, tdClass } from "@/components/ui/styles";
import { api, DriverPayout, RentalExpense, RentalMaintenance, RentalTrip, RentalRenter } from "@/lib/api";
import { downloadStyledExcel } from "@/lib/download";

type Tab = "overview" | "trips" | "expenses" | "maintenance" | "payouts";

const firstOfMonth = () => new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
const today = () => new Date().toISOString().slice(0, 10);

function amount(value?: string | number) {
  return Number(value ?? 0).toLocaleString("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });
}

export default function RentalReportsPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(today());
  const [trips, setTrips] = useState<RentalTrip[]>([]);
  const [expenses, setExpenses] = useState<RentalExpense[]>([]);
  const [maintenance, setMaintenance] = useState<RentalMaintenance[]>([]);
  const [payouts, setPayouts] = useState<DriverPayout[]>([]);
  const [renters, setRenters] = useState<RentalRenter[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    Promise.all([
      api.listRentalTrips(),
      api.listRentalExpenses(),
      api.listRentalMaintenance(),
      api.listDriverPayouts(),
      api.listRenters(),
    ]).then(([tripData, expenseData, maintenanceData, payoutData, renterData]) => {
      setTrips(tripData);
      setExpenses(expenseData);
      setMaintenance(maintenanceData);
      setPayouts(payoutData);
      setRenters(renterData);
    }).finally(() => setLoading(false));
  }, []);

  const filteredTrips = useMemo(() => trips.filter((trip) => trip.starts_at.slice(0, 10) >= from && trip.starts_at.slice(0, 10) <= to), [trips, from, to]);
  const filteredExpenses = useMemo(() => expenses.filter((expense) => expense.expense_date >= from && expense.expense_date <= to), [expenses, from, to]);
  const filteredMaintenance = useMemo(() => maintenance.filter((record) => record.maintenance_date >= from && record.maintenance_date <= to), [maintenance, from, to]);
  const filteredPayouts = useMemo(() => payouts.filter((payout) => payout.payment_date >= from && payout.payment_date <= to), [payouts, from, to]);

  const tripRevenue = filteredTrips.filter((trip) => trip.status !== "cancelled").reduce((sum, trip) => sum + Number(trip.final_amount || 0), 0);
  const tripBalanceDue = filteredTrips.reduce((sum, trip) => sum + Number(trip.balance_due || 0), 0);
  const totalExpenses = filteredExpenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  const totalMaintenance = filteredMaintenance.reduce((sum, record) => sum + Number(record.cost), 0);
  const totalPayouts = filteredPayouts.reduce((sum, payout) => sum + Number(payout.net_paid), 0);

  async function exportReport() {
    setDownloading(true);
    try {
      if (tab === "trips") {
        await downloadStyledExcel({
          filename: `rental-trips-${from}-to-${to}.xlsx`, sheetName: "Trips", title: "Trip Report", subtitle: `${from} to ${to}`,
          columns: [
            { header: "Trip", key: "trip", width: 16, type: "text" },
            { header: "Renter", key: "renter", width: 22, type: "text" },
            { header: "Vehicle", key: "vehicle", width: 16, type: "text" },
            { header: "Status", key: "status", width: 14, type: "text" },
            { header: "Revenue", key: "revenue", width: 16, type: "currency" },
            { header: "Balance Due", key: "balance_due", width: 16, type: "currency" },
          ],
          rows: filteredTrips.map((trip) => ({ trip: trip.trip_no, renter: trip.renter_name, vehicle: trip.vehicle_no, status: trip.status, revenue: Number(trip.final_amount), balance_due: Number(trip.balance_due) })),
        });
      } else if (tab === "expenses") {
        await downloadStyledExcel({
          filename: `rental-expenses-${from}-to-${to}.xlsx`, sheetName: "Expenses", title: "Rental Expense Report", subtitle: `${from} to ${to}`,
          columns: [
            { header: "Date", key: "date", width: 14, type: "text" }, { header: "Category", key: "category", width: 18, type: "text" },
            { header: "Trip", key: "trip", width: 16, type: "text" }, { header: "Vehicle", key: "vehicle", width: 16, type: "text" },
            { header: "Paid By", key: "paidBy", width: 14, type: "text" }, { header: "Payment Method", key: "paymentMode", width: 18, type: "text" },
            { header: "Amount", key: "amount", width: 16, type: "currency" },
          ],
          rows: filteredExpenses.map((expense) => ({ date: expense.expense_date, category: expense.category, trip: expense.trip_no ?? "", vehicle: expense.vehicle_no ?? "", paidBy: expense.paid_by === "owner" ? "Business" : expense.paid_by, paymentMode: expense.payment_mode, amount: Number(expense.amount) })),
          totals: { amount: totalExpenses },
        });
      } else if (tab === "maintenance") {
        await downloadStyledExcel({
          filename: `maintenance-${from}-to-${to}.xlsx`, sheetName: "Maintenance", title: "Maintenance Report", subtitle: `${from} to ${to}`,
          columns: [
            { header: "Date", key: "date", width: 14, type: "text" }, { header: "Vehicle", key: "vehicle", width: 16, type: "text" },
            { header: "Type", key: "type", width: 16, type: "text" }, { header: "Status", key: "status", width: 14, type: "text" },
            { header: "Cost", key: "cost", width: 16, type: "currency" }, { header: "Description", key: "description", width: 24, type: "text" },
          ],
          rows: filteredMaintenance.map((record) => ({ date: record.maintenance_date, vehicle: record.vehicle_no, type: record.maintenance_type, status: record.status, cost: Number(record.cost), description: record.description ?? "" })),
          totals: { cost: totalMaintenance },
        });
      } else if (tab === "payouts") {
        await downloadStyledExcel({
          filename: `driver-payouts-${from}-to-${to}.xlsx`, sheetName: "Payouts", title: "Driver Payout Report", subtitle: `${from} to ${to}`,
          columns: [
            { header: "Date", key: "date", width: 14, type: "text" }, { header: "Driver", key: "driver", width: 22, type: "text" },
            { header: "Period", key: "period", width: 24, type: "text" }, { header: "Trips", key: "trips", width: 24, type: "text" },
            { header: "Net Paid", key: "paid", width: 16, type: "currency" },
          ],
          rows: filteredPayouts.map((payout) => ({ date: payout.payment_date, driver: payout.driver_name, period: `${payout.period_from} to ${payout.period_to}`, trips: payout.trip_numbers.join(", "), paid: Number(payout.net_paid) })),
          totals: { paid: totalPayouts },
        });
      }
    } finally {
      setDownloading(false);
    }
  }

  return (
    <AppShell title="Rental Reports">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <DateRangeFilter from={from} to={to} onFrom={setFrom} onTo={setTo} />
        {tab !== "overview" && (
          <button onClick={exportReport} disabled={downloading} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700">
            {downloading ? "Preparing..." : "Export Excel"}
          </button>
        )}
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {([
          ["overview", "Overview"], ["trips", "Trips & Revenue"], ["expenses", "Expenses"],
          ["maintenance", "Maintenance"], ["payouts", "Driver Payouts"],
        ] as [Tab, string][]).map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)} className={`rounded-lg px-3 py-2 text-sm font-medium ${tab === key ? "bg-emerald-600 text-white" : "border border-slate-200 bg-white text-slate-600"}`}>
            {label}
          </button>
        ))}
      </div>

      {loading ? <p className="text-sm text-slate-500">Loading reports…</p> : (
        <>
          {tab === "overview" && (
            <div className="flex flex-col gap-6">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                {[
                  ["Trip Revenue", tripRevenue, "text-emerald-700"],
                  ["Rental Expenses", totalExpenses, "text-red-600"],
                  ["Maintenance", totalMaintenance, "text-red-600"],
                  ["Driver Payouts", totalPayouts, "text-red-600"],
                  ["Trip Balance Due", tripBalanceDue, "text-amber-700"],
                ].map(([label, value, color]) => (
                  <Card key={String(label)}><p className="text-xs text-slate-500">{label}</p><p className={`mt-2 text-xl font-semibold ${color}`}>{amount(Number(value))}</p></Card>
                ))}
              </div>
              <Card>
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Renter Balances</h2>
                <div className="space-y-3 sm:hidden">
                  {renters.map((renter) => (
                    <article key={renter.id} className="rounded-lg border border-slate-200 bg-white p-3">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-semibold text-slate-900">{renter.name}</p>
                        <p className="shrink-0 font-semibold text-slate-900">{amount(renter.outstanding_balance)}</p>
                      </div>
                      <p className="mt-2 text-xs text-slate-500">{renter.total_trips} trips · Balance due</p>
                    </article>
                  ))}
                  {!renters.length && <p className="text-sm text-slate-500">No renter balances in this period.</p>}
                </div>
                <div className={`${tableWrapClass} hidden sm:block`}>
                  <table className="w-full text-sm"><thead><tr>{["Renter", "Trips", "Balance Due"].map((h) => <th key={h} className={thClass}>{h}</th>)}</tr></thead>
                    <tbody>{renters.map((renter) => <tr key={renter.id}><td className={tdClass}>{renter.name}</td><td className={tdClass}>{renter.total_trips}</td><td className={tdClass}>{amount(renter.outstanding_balance)}</td></tr>)}</tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {tab === "trips" && (
            <>
            <div className="space-y-3 sm:hidden">
              {filteredTrips.map((trip) => (
                <article key={trip.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="text-xs text-slate-500">Trip</p><p className="mt-0.5 font-semibold text-slate-900">{trip.trip_no}</p></div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium capitalize text-slate-700">{trip.status}</span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-4">
                    <div><p className="text-xs text-slate-500">Renter</p><p className="mt-1 text-sm font-medium text-slate-700">{trip.renter_name}</p></div>
                    <div><p className="text-xs text-slate-500">Vehicle</p><p className="mt-1 text-sm font-medium text-slate-700">{trip.vehicle_no}</p></div>
                    <div className="col-span-2"><p className="text-xs text-slate-500">Date</p><p className="mt-1 text-sm text-slate-700">{new Date(trip.starts_at).toLocaleDateString("en-IN")}</p></div>
                    <div><p className="text-xs text-slate-500">Revenue</p><p className="mt-1 text-sm font-semibold text-slate-900">{amount(trip.final_amount)}</p></div>
                    <div><p className="text-xs text-slate-500">Balance due</p><p className="mt-1 text-sm font-semibold text-slate-900">{amount(trip.balance_due)}</p></div>
                  </div>
                </article>
              ))}
              {!filteredTrips.length && <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No trips in this period.</p>}
            </div>
            <div className={`${tableWrapClass} hidden sm:block`}><table className="w-full text-sm"><thead><tr>{["Trip", "Renter", "Vehicle", "Dates", "Status", "Revenue", "Balance Due"].map((h) => <th key={h} className={thClass}>{h}</th>)}</tr></thead>
              <tbody>{filteredTrips.map((trip) => <tr key={trip.id}><td className={tdClass}>{trip.trip_no}</td><td className={tdClass}>{trip.renter_name}</td><td className={tdClass}>{trip.vehicle_no}</td><td className={tdClass}>{new Date(trip.starts_at).toLocaleDateString("en-IN")}</td><td className={tdClass}>{trip.status}</td><td className={tdClass}>{amount(trip.final_amount)}</td><td className={tdClass}>{amount(trip.balance_due)}</td></tr>)}</tbody>
            </table></div>
            </>
          )}

          {tab === "expenses" && (
            <>
            <div className="space-y-3 sm:hidden">
              {filteredExpenses.map((expense) => (
                <article key={expense.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="text-xs text-slate-500">{expense.expense_date.slice(0, 10)}</p><p className="mt-0.5 font-semibold text-slate-900">{expense.category}</p></div>
                    <p className="shrink-0 font-semibold text-slate-900">{amount(expense.amount)}</p>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-4">
                    <div><p className="text-xs text-slate-500">Trip</p><p className="mt-1 text-sm text-slate-700">{expense.trip_no ?? "—"}</p></div>
                    <div><p className="text-xs text-slate-500">Vehicle</p><p className="mt-1 text-sm text-slate-700">{expense.vehicle_no ?? "—"}</p></div>
                    <div><p className="text-xs text-slate-500">Paid by</p><p className="mt-1 text-sm capitalize text-slate-700">{expense.paid_by === "owner" ? "Business" : expense.paid_by}</p></div>
                    <div><p className="text-xs text-slate-500">Payment method</p><p className="mt-1 text-sm capitalize text-slate-700">{expense.payment_mode.replace(/_/g, " ")}</p></div>
                  </div>
                </article>
              ))}
              {!filteredExpenses.length && <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No expenses in this period.</p>}
            </div>
            <div className={`${tableWrapClass} hidden sm:block`}><table className="w-full text-sm"><thead><tr>{["Date", "Category", "Trip", "Vehicle", "Paid By", "Payment Method", "Amount"].map((h) => <th key={h} className={thClass}>{h}</th>)}</tr></thead>
              <tbody>{filteredExpenses.map((expense) => <tr key={expense.id}><td className={tdClass}>{expense.expense_date}</td><td className={tdClass}>{expense.category}</td><td className={tdClass}>{expense.trip_no ?? "—"}</td><td className={tdClass}>{expense.vehicle_no ?? "—"}</td><td className={tdClass}>{expense.paid_by === "owner" ? "Business" : expense.paid_by}</td><td className={tdClass}>{expense.payment_mode}</td><td className={tdClass}>{amount(expense.amount)}</td></tr>)}</tbody>
            </table></div>
            </>
          )}

          {tab === "maintenance" && (
            <>
            <div className="space-y-3 sm:hidden">
              {filteredMaintenance.map((record) => (
                <article key={record.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="text-xs text-slate-500">{record.vehicle_no} · {record.maintenance_date}</p><p className="mt-0.5 font-semibold capitalize text-slate-900">{record.maintenance_type.replace(/_/g, " ")}</p></div>
                    <p className="shrink-0 font-semibold text-slate-900">{amount(record.cost)}</p>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-4">
                    <div><p className="text-xs text-slate-500">Status</p><p className="mt-1 text-sm capitalize text-slate-700">{record.status.replace(/_/g, " ")}</p></div>
                    <div><p className="text-xs text-slate-500">Description</p><p className="mt-1 break-words text-sm text-slate-700">{record.description ?? "—"}</p></div>
                  </div>
                </article>
              ))}
              {!filteredMaintenance.length && <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No maintenance in this period.</p>}
            </div>
            <div className={`${tableWrapClass} hidden sm:block`}><table className="w-full text-sm"><thead><tr>{["Date", "Vehicle", "Type", "Cost", "Status", "Description"].map((h) => <th key={h} className={thClass}>{h}</th>)}</tr></thead>
              <tbody>{filteredMaintenance.map((record) => <tr key={record.id}><td className={tdClass}>{record.maintenance_date}</td><td className={tdClass}>{record.vehicle_no}</td><td className={tdClass}>{record.maintenance_type}</td><td className={tdClass}>{amount(record.cost)}</td><td className={tdClass}>{record.status}</td><td className={tdClass}>{record.description ?? "—"}</td></tr>)}</tbody>
            </table></div>
            </>
          )}

          {tab === "payouts" && (
            <>
            <div className="space-y-3 sm:hidden">
              {filteredPayouts.map((payout) => (
                <article key={payout.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="text-xs text-slate-500">{payout.payment_date}</p><p className="mt-0.5 font-semibold text-slate-900">{payout.driver_name}</p></div>
                    <p className="shrink-0 font-semibold text-slate-900">{amount(payout.net_paid)}</p>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-4">
                    <div className="col-span-2"><p className="text-xs text-slate-500">Period</p><p className="mt-1 text-sm text-slate-700">{payout.period_from} – {payout.period_to}</p></div>
                    <div className="col-span-2"><p className="text-xs text-slate-500">Trips</p><p className="mt-1 break-words text-sm text-slate-700">{payout.trip_numbers.join(", ") || "—"}</p></div>
                  </div>
                </article>
              ))}
              {!filteredPayouts.length && <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No payouts in this period.</p>}
            </div>
            <div className={`${tableWrapClass} hidden sm:block`}><table className="w-full text-sm"><thead><tr>{["Date", "Driver", "Period", "Trips", "Net Paid"].map((h) => <th key={h} className={thClass}>{h}</th>)}</tr></thead>
              <tbody>{filteredPayouts.map((payout) => <tr key={payout.id}><td className={tdClass}>{payout.payment_date}</td><td className={tdClass}>{payout.driver_name}</td><td className={tdClass}>{payout.period_from} – {payout.period_to}</td><td className={tdClass}>{payout.trip_numbers.join(", ") || "—"}</td><td className={tdClass}>{amount(payout.net_paid)}</td></tr>)}</tbody>
            </table></div>
            </>
          )}
        </>
      )}
    </AppShell>
  );
}
