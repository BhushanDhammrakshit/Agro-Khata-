"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DatePicker } from "@/components/ui/DatePicker";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DateTimePicker } from "@/components/ui/DateTimePicker";
import { CardDataLoading } from "@/components/ui/CardDataLoading";
import { TableDataLoading } from "@/components/ui/TableDataLoading";
import { inputClass, tableWrapClass, tdClass, thClass } from "@/components/ui/styles";
import { useFloatingPosition } from "@/lib/use-floating-position";
import {
  api,
  ApiError,
  Driver,
  DriverPayout,
  RentalMaintenance,
  RentalExpense,
  RentalRenter,
  RentalTrip,
  RentalTripPayment,
  RentalRecordCollection,
  Vehicle,
} from "@/lib/api";
import { EXPENSE_CATEGORIES } from "@/lib/expense-categories";
import { RentalSectionTabs } from "@/components/RentalSectionTabs";

type Resource = "renters" | "trips" | "maintenance" | "expenses" | "driver-payouts";
type Field = { key: string; label: string; type?: string; options?: [string, string][]; required?: boolean; multiple?: boolean };
type QuickCreateEntity = "renter" | "vehicle" | "driver";
type NewTripEntityField = "renterId" | "vehicleId" | "driverId";

const EXPENSES_PER_PAGE = 15;
const loadingColumnCounts: Record<Resource, number> = {
  renters: 6,
  trips: 7,
  maintenance: 7,
  expenses: 9,
  "driver-payouts": 10,
};

function SearchableSelect({
  id,
  value,
  options,
  placeholder,
  disabled,
  required,
  onChange,
}: {
  id: string;
  value: string;
  options: [string, string][];
  placeholder: string;
  disabled?: boolean;
  required?: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapperRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const dropdownRect = useFloatingPosition(wrapperRef, open);
  const selected = options.find(([optionValue]) => optionValue === value);
  const filtered = options.filter(([, label]) => label.toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    if (!open) return;
    function close(e: MouseEvent) {
      const target = e.target as Node;
      if (!wrapperRef.current?.contains(target) && !dropdownRef.current?.contains(target)) setOpen(false);
    }
    document.addEventListener("mousedown", close, true);
    return () => document.removeEventListener("mousedown", close, true);
  }, [open]);

  return (
    <div ref={wrapperRef} className="relative min-w-0 flex-1">
      <input
        id={id}
        value={open ? query : selected?.[1] ?? ""}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        autoComplete="off"
        onFocus={() => { setQuery(""); setOpen(true); }}
        onChange={(e) => {
          setQuery(e.target.value);
          onChange("");
          setOpen(true);
        }}
        className={inputClass}
      />
      {open && !disabled && dropdownRect && typeof document !== "undefined" && createPortal(
        <div
          ref={dropdownRef}
          style={{
            position: "fixed",
            top: dropdownRect.placement === "bottom" ? dropdownRect.top : undefined,
            bottom: dropdownRect.placement === "top" ? dropdownRect.bottom : undefined,
            left: dropdownRect.left,
            width: dropdownRect.width,
            maxHeight: Math.min(dropdownRect.maxHeight, 224),
            zIndex: 110,
          }}
          className="overflow-y-auto border border-[var(--color-border)] bg-[var(--color-paper-light)] shadow-lg"
        >
          {filtered.length ? filtered.map(([optionValue, label]) => (
            <button
              key={optionValue}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(optionValue);
                setQuery("");
                setOpen(false);
              }}
              className="block w-full px-3 py-2 text-left text-sm text-[var(--color-ink)] hover:bg-[var(--color-paper)]"
            >
              {label}
            </button>
          )) : <p className="px-3 py-2 text-sm text-slate-500">No matches found.</p>}
        </div>,
        document.body,
      )}
    </div>
  );
}

const configs: Record<Resource, { title: string; fields: Field[] }> = {
  renters: {
    title: "People",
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
      { key: "expectedEndAt", label: "Trip end", type: "datetime-local", required: true },
      { key: "finalAmount", label: "Final amount (₹)", type: "number", required: true },
      { key: "paymentStatus", label: "Payment status", required: true, options: [["paid", "Paid"], ["unpaid", "Unpaid"]] },
      { key: "paymentDate", label: "Payment date", type: "date", required: true },
      { key: "paymentMode", label: "Payment mode", options: [["cash", "Cash"], ["upi", "UPI"], ["bank_transfer", "Bank transfer"], ["cheque", "Cheque"], ["card", "Card"], ["other", "Other"]] },
      { key: "notes", label: "Trip notes" },
    ],
  },
  maintenance: {
    title: "Fleet",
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
    title: "Money",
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
    title: "Money",
    fields: [
      { key: "tripId", label: "Trip", options: [] },
      { key: "vehicleId", label: "Vehicle", options: [] },
      { key: "expenseDate", label: "Date", type: "date", required: true },
      { key: "category", label: "Category", required: true, options: EXPENSE_CATEGORIES.map((category) => [category, category]) as [string, string][] },
      { key: "amount", label: "Amount (₹)", type: "number", required: true },
      { key: "paidBy", label: "Paid by", options: [["owner", "Business"], ["driver", "Driver"], ["renter", "Renter"]] },
      { key: "paymentMode", label: "Payment method", options: [["cash", "Cash"], ["upi", "UPI"], ["bank_transfer", "Bank transfer"], ["card", "Card"], ["other", "Other"]] },
      { key: "notes", label: "Notes" },
    ],
  },
};

const initialForm: Record<Resource, Record<string, string>> = {
  renters: { name: "", phone: "", alternatePhone: "", address: "", renterType: "individual", notes: "" },
  trips: { renterId: "", vehicleId: "", driverId: "", selfDrive: "", pickupLocation: "", destination: "", startsAt: "", expectedEndAt: "", finalAmount: "0", paymentStatus: "paid", paymentDate: todayIso(), paymentMode: "other", notes: "" },
  maintenance: { vehicleId: "", maintenanceType: "service", maintenanceDate: "", cost: "", description: "", nextServiceDate: "", status: "completed" },
  "driver-payouts": { driverId: "", tripIds: "", periodFrom: "", periodTo: "", basePay: "0", tripAllowances: "0", advancesDeducted: "0", netPaid: "", paymentDate: "", paymentMode: "cash" },
  expenses: { tripId: "", vehicleId: "", expenseDate: "", category: "", amount: "", paidBy: "owner", paymentMode: "cash", notes: "" },
};

const initialNewTripForm = {
  renterId: "",
  vehicleId: "",
  driverId: "",
  selfDrive: "",
  pickupLocation: "",
  destination: "",
  startsAt: "",
  expectedEndAt: "",
  finalAmount: "0",
  paymentStatus: "paid",
  paymentDate: todayIso(),
  paymentMode: "other",
  notes: "",
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function formatAmount(value?: string) {
  return `₹${Number(value ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function RentalResourceClient({ resource }: { resource: Resource }) {
  const formResource = resource;
  const { title } = configs[resource];
  const [form, setForm] = useState(initialForm[resource]);
  const [renters, setRenters] = useState<RentalRenter[]>([]);
  const [trips, setTrips] = useState<RentalTrip[]>([]);
  const [maintenance, setMaintenance] = useState<RentalMaintenance[]>([]);
  const [payouts, setPayouts] = useState<DriverPayout[]>([]);
  const [expenses, setExpenses] = useState<RentalExpense[]>([]);
  const [expensePage, setExpensePage] = useState(1);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showTripForm, setShowTripForm] = useState(false);
  const [resourceFormOpen, setResourceFormOpen] = useState(false);
  const [editingTripId, setEditingTripId] = useState<string | null>(null);
  const [editingRecord, setEditingRecord] = useState<{ resource: Resource; id: string } | null>(null);
  const [recordToDelete, setRecordToDelete] = useState<{ resource: Resource; id: string; label: string } | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [tripToDelete, setTripToDelete] = useState<RentalTrip | null>(null);
  const [expandedTripExpenses, setExpandedTripExpenses] = useState<string | null>(null);
  const [deleteTripSaving, setDeleteTripSaving] = useState(false);
  const [deleteTripError, setDeleteTripError] = useState<string | null>(null);
  const [quickCreate, setQuickCreate] = useState<QuickCreateEntity | null>(null);
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [addingCategory, setAddingCategory] = useState(false);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [createTripOpen, setCreateTripOpen] = useState(false);
  const [createTripSaving, setCreateTripSaving] = useState(false);
  const [createTripError, setCreateTripError] = useState<string | null>(null);
  const [newTripForm, setNewTripForm] = useState(initialNewTripForm);
  const [paymentTrip, setPaymentTrip] = useState<RentalTrip | null>(null);
  const [tripPayments, setTripPayments] = useState<RentalTripPayment[]>([]);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    paymentDate: todayIso(),
    paymentMode: "cash" as RentalTripPayment["payment_mode"],
    referenceNo: "",
    notes: "",
  });
  const [quickForm, setQuickForm] = useState({
    name: "",
    phone: "",
    alternatePhone: "",
    address: "",
    renterType: "individual" as "individual" | "company",
    vehicleNo: "",
    vehicleName: "",
    loadCapacity: "",
    licenceNo: "",
  });
  const expensePageCount = Math.max(1, Math.ceil(expenses.length / EXPENSES_PER_PAGE));
  const currentExpensePage = Math.min(expensePage, expensePageCount);
  const visibleExpenses = expenses.slice(
    (currentExpensePage - 1) * EXPENSES_PER_PAGE,
    currentExpensePage * EXPENSES_PER_PAGE,
  );

  const load = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setError(null);
    try {
      const tenant = await api.getMyTenant();
      let restoredCache = false;
      const restore = <T extends object,>(
        collection: RentalRecordCollection,
        setter: (records: T[]) => void,
      ) => {
        const cached = api.getCachedRentalRecords<T>(tenant.id, collection);
        if (cached !== null) {
          setter(cached);
          restoredCache = true;
        }
      };
      if (resource === "renters") restore<RentalRenter>("renters", setRenters);
      if (resource === "trips") {
        restore<RentalRenter>("renters", setRenters);
        restore<Vehicle>("vehicles", (records) => setVehicles(records.filter((record) => record.isActive)));
        restore<Driver>("drivers", (records) => setDrivers(records.filter((record) => record.isActive)));
        restore<RentalTrip>("trips", setTrips);
        restore<RentalExpense>("expenses", setExpenses);
      }
      if (resource === "maintenance" || resource === "expenses") {
        restore<RentalRenter>("renters", setRenters);
        restore<Vehicle>("vehicles", (records) => setVehicles(records.filter((record) => record.isActive)));
        restore<Driver>("drivers", (records) => setDrivers(records.filter((record) => record.isActive)));
        restore<RentalMaintenance>("maintenance", setMaintenance);
        restore<RentalTrip>("trips", setTrips);
        restore<RentalExpense>("expenses", setExpenses);
      }
      if (resource === "driver-payouts") {
        restore<Driver>("drivers", (records) => setDrivers(records.filter((record) => record.isActive)));
        restore<DriverPayout>("driver-payouts", setPayouts);
        restore<RentalTrip>("trips", setTrips);
      }
      if (restoredCache) setLoading(false);
      if (resource === "renters") setRenters(await api.listRenters());
      if (resource === "trips") {
        const [r, v, d, t, e] = await Promise.all([
          api.listRenters(),
          api.listVehicles(),
          api.listDrivers(),
          api.listRentalTrips(),
          api.listRentalExpenses(),
        ]);
        setRenters(r);
        setVehicles(v.filter((x) => x.isActive));
        setDrivers(d.filter((x) => x.isActive));
        setTrips(t);
        setExpenses(e);
      }
      if (resource === "maintenance" || resource === "expenses") {
        const [r, v, d, m, t, e] = await Promise.all([
          api.listRenters(),
          api.listVehicles(),
          api.listDrivers(),
          api.listRentalMaintenance(),
          api.listRentalTrips(),
          api.listRentalExpenses(),
        ]);
        setRenters(r);
        setVehicles(v.filter((x) => x.isActive));
        setDrivers(d.filter((x) => x.isActive));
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

  async function openTripPayments(trip: RentalTrip) {
    setPaymentTrip(trip);
    setTripPayments([]);
    setPaymentError(null);
    setPaymentForm({
      amount: "",
      paymentDate: todayIso(),
      paymentMode: "cash",
      referenceNo: "",
      notes: "",
    });
    setPaymentLoading(true);
    try {
      setTripPayments(await api.listRentalTripPayments(trip.id));
    } catch (e) {
      setPaymentError(e instanceof ApiError ? e.message : "Failed to load trip payments.");
    } finally {
      setPaymentLoading(false);
    }
  }

  async function submitTripPayment(event: FormEvent) {
    event.preventDefault();
    if (!paymentTrip) return;
    setPaymentSaving(true);
    setPaymentError(null);
    try {
      const payment = await api.createRentalTripPayment(paymentTrip.id, {
        amount: paymentForm.amount,
        paymentDate: paymentForm.paymentDate,
        paymentMode: paymentForm.paymentMode,
        referenceNo: paymentForm.referenceNo || undefined,
        notes: paymentForm.notes || undefined,
      });
      setTripPayments((current) => [payment, ...current]);
      const updatedTrips = await api.listRentalTrips();
      setTrips(updatedTrips);
      setPaymentTrip(updatedTrips.find((trip) => trip.id === paymentTrip.id) ?? paymentTrip);
      setPaymentForm((current) => ({
        ...current,
        amount: "",
        referenceNo: "",
        notes: "",
      }));
    } catch (e) {
      setPaymentError(e instanceof ApiError ? e.message : "Failed to record payment.");
    } finally {
      setPaymentSaving(false);
    }
  }

  function beginEditRenter(renter: RentalRenter) {
    setForm({
      name: renter.name,
      phone: renter.phone ?? "",
      alternatePhone: renter.alternate_phone ?? "",
      address: renter.address ?? "",
      renterType: renter.renter_type,
      notes: renter.notes ?? "",
      doNotRent: String(renter.do_not_rent),
    });
    setEditingRecord({ resource: "renters", id: renter.id });
    setResourceFormOpen(true);
  }

  function beginEditMaintenance(record: RentalMaintenance) {
    setForm({
      vehicleId: record.vehicle_id,
      maintenanceType: record.maintenance_type,
      maintenanceDate: record.maintenance_date.slice(0, 10),
      cost: record.cost,
      description: record.description ?? "",
      nextServiceDate: record.next_service_date?.slice(0, 10) ?? "",
      status: record.status,
    });
    setEditingRecord({ resource: "maintenance", id: record.id });
    setResourceFormOpen(true);
  }

  function beginEditExpense(expense: RentalExpense) {
    setForm({
      tripId: expense.trip_id ?? "",
      vehicleId: expense.vehicle_id ?? "",
      expenseDate: expense.expense_date.slice(0, 10),
      category: expense.category,
      amount: expense.amount,
      paidBy: expense.paid_by,
      paymentMode: expense.payment_mode,
      notes: expense.notes ?? expense.description ?? "",
    });
    setEditingRecord({ resource: "expenses", id: expense.id });
    setResourceFormOpen(true);
  }

  function beginEditPayout(payout: DriverPayout) {
    setForm({
      driverId: payout.driver_id,
      tripIds: payout.trip_ids.join(","),
      periodFrom: payout.period_from.slice(0, 10),
      periodTo: payout.period_to.slice(0, 10),
      basePay: payout.base_pay,
      tripAllowances: payout.trip_allowances,
      advancesDeducted: payout.advances_deducted,
      netPaid: payout.net_paid,
      paymentDate: payout.payment_date.slice(0, 10),
      paymentMode: payout.payment_mode,
    });
    setEditingRecord({ resource: "driver-payouts", id: payout.id });
    setResourceFormOpen(true);
  }

  function cancelEditRecord() {
    setEditingRecord(null);
    setForm(initialForm[formResource]);
    setError(null);
    setResourceFormOpen(false);
  }

  function requestDeleteRecord(targetResource: Resource, id: string, label: string) {
    setDeleteError(null);
    setRecordToDelete({ resource: targetResource, id, label });
  }

  async function confirmDeleteRecord() {
    if (!recordToDelete || recordToDelete.resource === "trips") return;
    setDeleteSaving(true);
    setDeleteError(null);
    try {
      if (recordToDelete.resource === "renters") await api.deleteRenter(recordToDelete.id);
      else if (recordToDelete.resource === "maintenance") await api.deleteRentalMaintenance(recordToDelete.id);
      else if (recordToDelete.resource === "expenses") await api.deleteRentalExpense(recordToDelete.id);
      else await api.deleteDriverPayout(recordToDelete.id);
      if (editingRecord?.id === recordToDelete.id) cancelEditRecord();
      setRecordToDelete(null);
      await load();
    } catch (e) {
      setDeleteError(e instanceof ApiError ? e.message : `Failed to delete ${recordToDelete.resource}.`);
    } finally {
      setDeleteSaving(false);
    }
  }

  function setNewTripField(key: keyof typeof initialNewTripForm, value: string) {
    setNewTripForm((current) => ({ ...current, [key]: value }));
  }

  function setQuickField(key: keyof typeof quickForm, value: string) {
    setQuickForm((current) => ({ ...current, [key]: value }));
  }

  function openQuickCreate(entity: QuickCreateEntity) {
    setQuickForm({
      name: "",
      phone: "",
      alternatePhone: "",
      address: "",
      renterType: "individual",
      vehicleNo: "",
      vehicleName: "",
      loadCapacity: "",
      licenceNo: "",
    });
    setQuickError(null);
    setQuickCreate(entity);
  }

  async function submitQuickCreate(event: FormEvent) {
    event.preventDefault();
    if (!quickCreate) return;
    setQuickSaving(true);
    setQuickError(null);
    try {
      if (quickCreate === "renter") {
        const renter = await api.createRenter({
          name: quickForm.name.trim(),
          phone: quickForm.phone || undefined,
          alternatePhone: quickForm.alternatePhone || undefined,
          address: quickForm.address || undefined,
          renterType: quickForm.renterType,
        });
        setRenters((current) => [...current.filter((item) => item.id !== renter.id), renter]);
        if (createTripOpen) setNewTripField("renterId", renter.id);
        else set("renterId", renter.id);
      } else if (quickCreate === "vehicle") {
        const vehicle = await api.createVehicle({
          vehicleNo: quickForm.vehicleNo.trim(),
          name: quickForm.vehicleName || undefined,
          loadCapacity: quickForm.loadCapacity || undefined,
        });
        setVehicles((current) => [...current.filter((item) => item.id !== vehicle.id), vehicle]);
        if (createTripOpen) setNewTripField("vehicleId", vehicle.id);
        else set("vehicleId", vehicle.id);
      } else {
        const driver = await api.createDriver({
          name: quickForm.name.trim(),
          phone: quickForm.phone || undefined,
          licenceNo: quickForm.licenceNo || undefined,
        });
        setDrivers((current) => [...current.filter((item) => item.id !== driver.id), driver]);
        if (createTripOpen) setNewTripField("driverId", driver.id);
        else set("driverId", driver.id);
      }
      setQuickCreate(null);
    } catch (e) {
      setQuickError(e instanceof ApiError ? e.message : `Failed to add ${quickCreate}.`);
    } finally {
      setQuickSaving(false);
    }
  }

  function optionsFor(field: Field, targetResource: Resource): [string, string][] {
    if (targetResource === "expenses" && field.key === "category") {
      const categories = [...EXPENSE_CATEGORIES, ...expenses.map((expense) => expense.category)];
      const uniqueCategories = [...new Set(categories.filter((category) => category.trim()))];
      if (form.category && !uniqueCategories.includes(form.category)) uniqueCategories.push(form.category);
      return uniqueCategories.map((category) => [category, category]);
    }
    if (targetResource === "trips" && field.key === "renterId") {
      return renters.map((r) => [r.id, `${r.name}${r.do_not_rent ? " (do not rent)" : ""}`]);
    }
    if ((targetResource === "trips" || targetResource === "maintenance" || targetResource === "expenses") && field.key === "vehicleId") {
      return vehicles.map((v) => [v.id, `${v.vehicleNo}${v.name ? ` · ${v.name}` : ""}`]);
    }
    if ((targetResource === "trips" && field.key === "driverId") || (targetResource === "driver-payouts" && field.key === "driverId")) {
      return drivers.map((d) => [d.id, d.name]);
    }
    if (targetResource === "driver-payouts" && field.key === "tripIds") {
      return trips.filter((t) => t.driver_id === form.driverId && t.status !== "cancelled")
        .map((t) => [t.id, `${t.trip_no} · ${t.renter_name}`]);
    }
    if (targetResource === "expenses" && field.key === "tripId") {
      return trips.filter((t) => t.status !== "cancelled")
        .map((t) => [t.id, `${t.trip_no} · ${t.renter_name} · ${t.vehicle_no}`]);
    }
    return field.options ?? [];
  }

  function openCreateTrip() {
    setNewTripForm(initialNewTripForm);
    setCreateTripError(null);
    setCreateTripOpen(true);
  }

  async function submitCreateTrip(event: FormEvent) {
    event.preventDefault();
    if (!newTripForm.renterId || !newTripForm.vehicleId || (newTripForm.selfDrive !== "true" && !newTripForm.driverId)) {
      setCreateTripError("Select a renter, vehicle, and driver, or choose self-drive.");
      return;
    }
    if (!newTripForm.startsAt || !newTripForm.expectedEndAt) {
      setCreateTripError("Select a start and expected end date and time.");
      return;
    }

    const selectedRenter = renters.find((renter) => renter.id === newTripForm.renterId);
    if (selectedRenter?.do_not_rent && !window.confirm("This renter is marked do not rent. Book this trip anyway?")) return;

    setCreateTripSaving(true);
    setCreateTripError(null);
    try {
      const trip = await api.createRentalTrip({
        renterId: newTripForm.renterId,
        vehicleId: newTripForm.vehicleId,
        driverId: newTripForm.selfDrive === "true" ? undefined : newTripForm.driverId || undefined,
        selfDrive: newTripForm.selfDrive === "true",
        pickupLocation: newTripForm.pickupLocation || undefined,
        destination: newTripForm.destination || undefined,
        startsAt: newTripForm.startsAt,
        expectedEndAt: newTripForm.expectedEndAt,
        finalAmount: newTripForm.finalAmount,
        paymentStatus: newTripForm.paymentStatus as "paid" | "unpaid",
        paymentDate: newTripForm.paymentStatus === "paid" ? newTripForm.paymentDate : undefined,
        paymentMode: "other",
        notes: newTripForm.notes || undefined,
      });
      setTrips((current) => [...current.filter((item) => item.id !== trip.id), trip]);
      set("tripId", trip.id);
      set("vehicleId", newTripForm.vehicleId);
      setCreateTripOpen(false);
    } catch (e) {
      setCreateTripError(e instanceof ApiError ? e.message : "Failed to create trip.");
    } finally {
      setCreateTripSaving(false);
    }
  }

  function renderResourceFields(targetResource: Resource) {
    return (
      <>
        {configs[targetResource].fields.map((field) => {
          if (targetResource === "trips" && editingTripId && (field.key === "paymentDate" || field.key === "paymentMode" || field.key === "paymentStatus")) {
            return null;
          }
          if (targetResource === "trips" && !editingTripId && form.paymentStatus === "unpaid" && (field.key === "paymentDate" || field.key === "paymentMode")) {
            return null;
          }
          if (targetResource === "expenses" && field.key === "tripId") {
            return (
              <div key={field.key} className="block text-sm font-medium text-slate-700">
                <label htmlFor="expense-trip-picker" className="mb-1.5 block">{field.label}</label>
                <div className="flex items-start gap-2">
                  <SearchableSelect
                    id="expense-trip-picker"
                    value={form.tripId}
                    options={optionsFor(field, targetResource)}
                    placeholder="Search trips by number, renter, or vehicle…"
                    onChange={(value) => set("tripId", value)}
                  />
                  <button
                    type="button"
                    aria-label="Create trip"
                    title="Create trip"
                    onClick={openCreateTrip}
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border border-[var(--color-border)] bg-[var(--color-paper-light)] text-[var(--color-ink-soft)] hover:border-[var(--color-accent)] hover:text-[var(--color-ink)]"
                  >
                    <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5" aria-hidden="true">
                      <path fillRule="evenodd" d="M10 3a1 1 0 0 1 1 1v5h5a1 1 0 1 1 0 2h-5v5a1 1 0 1 1-2 0v-5H4a1 1 0 1 1 0-2h5V4a1 1 0 0 1 1-1Z" clipRule="evenodd" />
                    </svg>
                  </button>
                </div>
              </div>
            );
          }
          if (targetResource === "expenses" && field.key === "category") {
            return (
              <div key={field.key} className="block text-sm font-medium text-slate-700">
                <label htmlFor="expense-category" className="mb-1.5 block">{field.label} *</label>
                <div className="flex items-start gap-2">
                  <select
                    id="expense-category"
                    required
                    value={form.category}
                    onChange={(event) => set("category", event.target.value)}
                    className={inputClass}
                  >
                    <option value="">Select…</option>
                    {optionsFor(field, targetResource).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                  <button
                    type="button"
                    aria-label="Add category"
                    title="Add category"
                    onClick={() => {
                      setCategoryDraft("");
                      setCategoryError(null);
                      set("category", "");
                      setAddingCategory(true);
                    }}
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border border-[var(--color-border)] bg-[var(--color-paper-light)] text-[var(--color-ink-soft)] hover:border-[var(--color-accent)] hover:text-[var(--color-ink)]"
                  >
                    <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5" aria-hidden="true">
                      <path fillRule="evenodd" d="M10 3a1 1 0 0 1 1 1v5h5a1 1 0 1 1 0 2h-5v5a1 1 0 1 1-2 0v-5H4a1 1 0 1 1 0-2h5V4a1 1 0 0 1 1-1Z" clipRule="evenodd" />
                    </svg>
                  </button>
                </div>
                {addingCategory && (
                  <div className="mt-2 flex items-start gap-2">
                    <input
                      autoFocus
                      aria-label="New expense category"
                      value={categoryDraft}
                      onChange={(event) => {
                        setCategoryDraft(event.target.value);
                        setCategoryError(null);
                      }}
                      placeholder="Enter a category"
                      className={inputClass}
                    />
                    <Button type="button" onClick={() => {
                      const category = categoryDraft.trim();
                      if (!category) {
                        setCategoryError("Enter a category name.");
                        return;
                      }
                      const existing = optionsFor(field, targetResource).find(([, label]) => label.toLowerCase() === category.toLowerCase());
                      set("category", existing?.[0] ?? category);
                      setAddingCategory(false);
                      setCategoryDraft("");
                    }}>Use category</Button>
                    <Button type="button" variant="secondary" onClick={() => {
                      setAddingCategory(false);
                      setCategoryDraft("");
                      setCategoryError(null);
                    }}>Cancel</Button>
                  </div>
                )}
                {categoryError && <p role="alert" className="mt-1 text-sm text-red-600">{categoryError}</p>}
              </div>
            );
          }
          if (targetResource === "expenses" && field.key === "vehicleId") {
            return (
              <div key={field.key} className="block text-sm font-medium text-slate-700">
                <label htmlFor="expense-vehicle-picker" className="mb-1.5 block">{field.label}</label>
                <div className="flex items-start gap-2">
                  <SearchableSelect
                    id="expense-vehicle-picker"
                    value={form.vehicleId}
                    options={optionsFor(field, targetResource)}
                    placeholder={`Search ${field.label.toLowerCase()}…`}
                    onChange={(value) => set("vehicleId", value)}
                  />
                  <button
                    type="button"
                    aria-label="Add new vehicle"
                    title="Add new vehicle"
                    onClick={() => openQuickCreate("vehicle")}
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border border-[var(--color-border)] bg-[var(--color-paper-light)] text-[var(--color-ink-soft)] hover:border-[var(--color-accent)] hover:text-[var(--color-ink)]"
                  >
                    <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5" aria-hidden="true">
                      <path fillRule="evenodd" d="M10 3a1 1 0 0 1 1 1v5h5a1 1 0 1 1 0 2h-5v5a1 1 0 1 1-2 0v-5H4a1 1 0 1 1 0-2h5V4a1 1 0 0 1 1-1Z" clipRule="evenodd" />
                    </svg>
                  </button>
                </div>
              </div>
            );
          }
          const isTripEntity = targetResource === "trips" && ["renterId", "vehicleId", "driverId"].includes(field.key);
          if (isTripEntity) {
            const entity: QuickCreateEntity = field.key === "renterId" ? "renter" : field.key === "vehicleId" ? "vehicle" : "driver";
            return (
              <div key={field.key} className="block text-sm font-medium text-slate-700">
                <label htmlFor={`trip-${field.key}`} className="mb-1.5 block">{field.label}{field.required ? " *" : ""}</label>
                <div className="flex items-start gap-2">
                  <SearchableSelect
                    id={`trip-${field.key}`}
                    value={form[field.key] ?? ""}
                    options={optionsFor(field, targetResource)}
                    placeholder={`Search ${field.label.toLowerCase()}…`}
                    disabled={entity === "driver" && form.selfDrive === "true"}
                    onChange={(value) => set(field.key, value)}
                  />
                  <button
                    type="button"
                    aria-label={`Add new ${entity}`}
                    title={`Add new ${entity}`}
                    disabled={entity === "driver" && form.selfDrive === "true"}
                    onClick={() => openQuickCreate(entity)}
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border border-[var(--color-border)] bg-[var(--color-paper-light)] text-[var(--color-ink-soft)] hover:border-[var(--color-accent)] hover:text-[var(--color-ink)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5" aria-hidden="true">
                      <path fillRule="evenodd" d="M10 3a1 1 0 0 1 1 1v5h5a1 1 0 1 1 0 2h-5v5a1 1 0 1 1-2 0v-5H4a1 1 0 1 1 0-2h5V4a1 1 0 0 1 1-1Z" clipRule="evenodd" />
                    </svg>
                  </button>
                </div>
              </div>
            );
          }
          if (field.type === "date") {
            return (
              <div key={field.key} className="block text-sm font-medium text-slate-700">
                <span className="mb-1.5 block">{field.label}{field.required ? " *" : ""}</span>
                <DatePicker
                  required={field.required}
                  value={form[field.key] ?? ""}
                  onChange={(value) => set(field.key, value)}
                />
              </div>
            );
          }
          if (targetResource === "trips" && field.type === "datetime-local") {
            return (
              <div key={field.key} className="block text-sm font-medium text-slate-700">
                <span className="mb-1.5 block">{field.label} *</span>
                <DateTimePicker
                  required={field.required}
                  value={form[field.key] ?? ""}
                  onChange={(value) => set(field.key, value)}
                />
              </div>
            );
          }
          return (
            <label key={field.key} className="block text-sm font-medium text-slate-700">
              <span className="mb-1.5 block">{field.label}{field.required ? " *" : ""}</span>
              {field.options ? (
              <select
                required={field.required
                  || (targetResource === "trips" && field.key === "driverId" && form.selfDrive !== "true")}
                disabled={targetResource === "trips" && field.key === "driverId" && form.selfDrive === "true"}
                multiple={field.multiple}
                value={field.multiple ? (form[field.key] || "").split(",").filter(Boolean) : form[field.key]}
                onChange={(e) => {
                  if (field.multiple) {
                    set(field.key, Array.from(e.target.selectedOptions).map((option) => option.value).join(","));
                  } else {
                    set(field.key, e.target.value);
                    if (targetResource === "driver-payouts" && field.key === "driverId") set("tripIds", "");
                  }
                }}
                className={inputClass}
              >
                {!field.multiple && <option value="">Select…</option>}
                {optionsFor(field, targetResource).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            ) : (
              <input
                required={field.required}
                type={field.type ?? "text"}
                min={field.type === "number" ? "0" : undefined}
                step={field.type === "number" ? "0.01" : undefined}
                value={form[field.key] ?? ""}
                onChange={(e) => set(field.key, e.target.value)}
                className={inputClass}
              />
            )}
            </label>
          );
        })}
        {targetResource === "trips" && (
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.selfDrive === "true"} onChange={(e) => set("selfDrive", String(e.target.checked))} />
            Self-drive
          </label>
        )}
        {targetResource === "renters" && (
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.doNotRent === "true"} onChange={(e) => set("doNotRent", String(e.target.checked))} />
            Do not rent
          </label>
        )}
      </>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (formResource === "trips") {
      if (!form.renterId) {
        setError("Select a renter before saving the trip.");
        return;
      }
      if (!form.vehicleId) {
        setError("Select a vehicle before saving the trip.");
        return;
      }
      if (form.selfDrive !== "true" && !form.driverId) {
        setError("Select a driver or choose self-drive.");
        return;
      }
      if (!form.startsAt || !form.expectedEndAt) {
        setError("Select a start and expected end date and time.");
        return;
      }
    }
    setSaving(true);
    setError(null);
    try {
      if (formResource === "renters") {
        const renterDto = {
          name: form.name,
          phone: form.phone || undefined,
          alternatePhone: form.alternatePhone || undefined,
          address: form.address || undefined,
          renterType: form.renterType as "individual" | "company",
          notes: form.notes || undefined,
          doNotRent: form.doNotRent === "true",
        };
        if (editingRecord?.resource === "renters") await api.updateRenter(editingRecord.id, renterDto);
        else await api.createRenter(renterDto);
      } else if (formResource === "trips") {
        const selectedRenter = renters.find((r) => r.id === form.renterId);
        if (selectedRenter?.do_not_rent && !window.confirm("This renter is marked do not rent. Book this trip anyway?")) {
          setSaving(false);
          return;
        }
        const tripDto = {
          renterId: form.renterId,
          vehicleId: form.vehicleId,
          driverId: form.selfDrive === "true" ? undefined : form.driverId || undefined,
          selfDrive: form.selfDrive === "true",
          pickupLocation: form.pickupLocation || undefined,
          destination: form.destination || undefined,
          startsAt: form.startsAt,
          expectedEndAt: form.expectedEndAt,
          finalAmount: form.finalAmount,
          ...(!editingTripId ? { paymentStatus: form.paymentStatus as "paid" | "unpaid" } : {}),
          ...(form.paymentStatus === "paid" ? { paymentDate: form.paymentDate, paymentMode: form.paymentMode } : {}),
          notes: form.notes || undefined,
        };
        if (editingTripId) await api.updateRentalTrip(editingTripId, tripDto);
        else await api.createRentalTrip(tripDto);
      } else if (formResource === "maintenance") {
        const maintenanceDto = {
          vehicleId: form.vehicleId,
          maintenanceType: form.maintenanceType,
          maintenanceDate: form.maintenanceDate,
          cost: form.cost,
          description: form.description || undefined,
          status: form.status as "in_progress" | "completed",
          nextServiceDate: form.nextServiceDate || undefined,
        };
        if (editingRecord?.resource === "maintenance") await api.updateRentalMaintenance(editingRecord.id, maintenanceDto);
        else await api.createRentalMaintenance(maintenanceDto);
      } else if (formResource === "expenses") {
        const expenseDto = {
          tripId: form.tripId || undefined,
          vehicleId: form.vehicleId || undefined,
          expenseDate: form.expenseDate,
          category: form.category,
          amount: form.amount,
          paidBy: form.paidBy as "owner" | "driver" | "renter",
          paymentMode: form.paymentMode,
          notes: form.notes || undefined,
        };
        if (editingRecord?.resource === "expenses") await api.updateRentalExpense(editingRecord.id, expenseDto);
        else await api.createRentalExpense(expenseDto);
      } else {
        const payoutDto = {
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
        };
        if (editingRecord?.resource === "driver-payouts") await api.updateDriverPayout(editingRecord.id, payoutDto);
        else await api.createDriverPayout(payoutDto);
      }
      setForm(initialForm[formResource]);
      setEditingRecord(null);
      setEditingTripId(null);
      setResourceFormOpen(false);
      if (formResource === "expenses") setExpensePage(1);
      if (resource === "trips") setShowTripForm(false);
      setAddingCategory(false);
      setCategoryDraft("");
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : `Failed to save ${configs[formResource].title.toLowerCase()}.`);
    } finally {
      setSaving(false);
    }
  }

  function beginEditTrip(trip: RentalTrip) {
    setShowTripForm(false);
    const toLocalInput = (value: string) => {
      const date = new Date(value);
      const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
      return local.toISOString().slice(0, 16);
    };
    setForm({
      renterId: trip.renter_id,
      vehicleId: trip.vehicle_id,
      driverId: trip.self_drive ? "" : trip.driver_id ?? "",
      selfDrive: String(trip.self_drive ?? !trip.driver_id),
      pickupLocation: trip.pickup_location ?? "",
      destination: trip.destination ?? "",
      startsAt: toLocalInput(trip.starts_at),
      expectedEndAt: toLocalInput(trip.expected_end_at),
      finalAmount: trip.final_amount ?? "0",
      notes: trip.notes ?? "",
    });
    setEditingTripId(trip.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEditTrip() {
    setEditingTripId(null);
    setForm(initialForm.trips);
  }

  async function updateTrip(trip: RentalTrip, status: "ongoing" | "completed" | "cancelled") {
    try {
      if (status === "completed") {
        await api.updateRentalTripStatus(trip.id, {
          status,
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

  function requestDeleteTrip(trip: RentalTrip) {
    setDeleteTripError(null);
    setTripToDelete(trip);
  }

  async function confirmDeleteTrip() {
    if (!tripToDelete) return;
    setDeleteTripSaving(true);
    setDeleteTripError(null);
    try {
      await api.deleteRentalTrip(tripToDelete.id);
      setTripToDelete(null);
      await load();
    } catch (e) {
      setDeleteTripError(e instanceof ApiError ? e.message : "Failed to delete trip.");
    } finally {
      setDeleteTripSaving(false);
    }
  }

  return (
    <AppShell title={title}>
      <div className="flex flex-col gap-5">
        {resource === "renters" && <RentalSectionTabs section="people" active="renters" />}
        {resource === "maintenance" && <RentalSectionTabs section="fleet" active="maintenance" />}
        {resource === "expenses" && <RentalSectionTabs section="money" active="expenses" />}
        {resource === "driver-payouts" && <RentalSectionTabs section="money" active="payouts" />}
        {resource === "trips" && !showTripForm && !editingTripId && (
          <div className="flex justify-end">
            <Button type="button" onClick={() => {
              setForm(initialForm.trips);
              setError(null);
              setResourceFormOpen(true);
              setShowTripForm(true);
            }}>
              Add Trip
            </Button>
          </div>
        )}
        {(!editingTripId && (resource !== "trips" || showTripForm || Boolean(editingRecord))) && <Card>
          <button
            type="button"
            aria-expanded={resourceFormOpen}
            onClick={() => setResourceFormOpen((open) => !open)}
            className="flex w-full items-center justify-between text-left text-sm font-semibold uppercase tracking-wide text-slate-500 sm:cursor-default"
          >
            <span>
              {editingRecord ? "Edit" : "Add"} {formResource === "driver-payouts" ? "Payout" : formResource === "expenses" ? "Expense" : formResource === "maintenance" ? "Record" : formResource === "trips" ? "Trip" : "Renter"}
            </span>
            <svg className={`h-4 w-4 text-emerald-600 transition-transform sm:hidden ${resourceFormOpen ? "rotate-45" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path strokeLinecap="round" d="M12 5v14M5 12h14" /></svg>
          </button>
          <div className={`grid overflow-hidden transition-[grid-template-rows] duration-[375ms] ease-in-out sm:grid-rows-[1fr] ${resourceFormOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
          <div className="min-h-0">
          <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {renderResourceFields(formResource)}
            <div className="flex items-end justify-end gap-2">
              {resource === "trips" && showTripForm && <Button type="button" variant="secondary" disabled={saving} onClick={() => {
                setShowTripForm(false);
                setError(null);
              }}>Cancel</Button>}
              {editingRecord && <Button type="button" variant="secondary" disabled={saving} onClick={cancelEditRecord}>Cancel</Button>}
              <Button type="submit" disabled={saving}>{saving ? "Saving…" : editingRecord ? "Save changes" : "Save"}</Button>
            </div>
          </form>
          </div>
          </div>
        </Card>}

        {error && !editingTripId && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {loading ? (
          <>
            <div className="sm:hidden">
              <CardDataLoading />
            </div>
            <div className={`${tableWrapClass} hidden sm:block`}>
              <TableDataLoading columns={loadingColumnCounts[resource]} />
            </div>
          </>
        ) : (
          <>
          <div className="space-y-3 sm:hidden">
            {resource === "renters" && renters.map((renter) => (
              <article key={renter.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-400">Renter</p>
                    <p className="mt-0.5 truncate text-lg font-semibold text-slate-900">{renter.name}</p>
                  </div>
                  <Badge tone={renter.do_not_rent ? "red" : "green"}>{renter.do_not_rent ? "Do not rent" : "Allowed"}</Badge>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-4">
                  <div><p className="text-xs font-medium text-slate-400">Phone</p><p className="mt-1 break-words text-sm font-medium text-slate-700">{renter.phone ?? "—"}</p></div>
                  <div><p className="text-xs font-medium text-slate-400">Trips</p><p className="mt-1 text-sm font-medium text-slate-700">{renter.total_trips}</p></div>
                  <div className="col-span-2"><p className="text-xs font-medium text-slate-400">Balance due</p><p className="mt-1 text-sm font-semibold text-slate-900">{formatAmount(renter.outstanding_balance)}</p></div>
                </div>
                <div className="mt-4 flex gap-4 border-t border-slate-100 pt-3 text-sm">
                  <button type="button" className="font-medium text-slate-700 hover:underline" onClick={() => beginEditRenter(renter)}>Edit</button>
                  <button type="button" className="font-medium text-red-700 hover:underline" onClick={() => requestDeleteRecord("renters", renter.id, renter.name)}>Delete</button>
                </div>
              </article>
            ))}
            {resource === "renters" && !renters.length && <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No renters yet.</p>}

            {resource === "trips" && trips.map((trip) => {
              const tripExpenses = expenses.filter((expense) => expense.trip_id === trip.id);
              return (
                <article key={trip.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-400">Trip</p>
                      <p className="mt-0.5 truncate text-lg font-semibold text-slate-900">{trip.trip_no}</p>
                    </div>
                    <Badge tone={trip.status === "completed" ? "green" : trip.status === "cancelled" ? "red" : "slate"}>{trip.status}</Badge>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-4">
                    <div><p className="text-xs font-medium text-slate-400">Renter</p><p className="mt-1 text-sm font-medium text-slate-700">{trip.renter_name}</p></div>
                    <div><p className="text-xs font-medium text-slate-400">Vehicle</p><p className="mt-1 text-sm font-medium text-slate-700">{trip.vehicle_no}</p></div>
                    <div className="col-span-2"><p className="text-xs font-medium text-slate-400">Dates</p><p className="mt-1 text-sm font-medium text-slate-700">{new Date(trip.starts_at).toLocaleDateString("en-IN")} – {new Date(trip.expected_end_at).toLocaleDateString("en-IN")}</p></div>
                    <div className="col-span-2"><p className="text-xs font-medium text-slate-400">Net payment</p><p className="mt-1 text-sm font-semibold text-slate-900">{formatAmount(trip.net_profit)}</p></div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-sm">
                    <button type="button" className="font-medium text-emerald-700 hover:underline" onClick={() => setExpandedTripExpenses((current) => current === trip.id ? null : trip.id)}>
                      {expandedTripExpenses === trip.id ? "Hide expenses" : "Expenses"}
                    </button>
                    <button type="button" className="font-medium text-emerald-700 hover:underline" onClick={() => void openTripPayments(trip)}>Payments</button>
                    {(trip.status === "booked" || trip.status === "ongoing" || trip.status === "completed") && <button type="button" className="font-medium text-slate-700 hover:underline" onClick={() => beginEditTrip(trip)}>Edit</button>}
                    {trip.status === "booked" && <button type="button" className="font-medium text-emerald-700 hover:underline" onClick={() => updateTrip(trip, "ongoing")}>Start</button>}
                    {trip.status === "ongoing" && <button type="button" className="font-medium text-emerald-700 hover:underline" onClick={() => updateTrip(trip, "completed")}>Complete</button>}
                    <button type="button" className="font-medium text-red-700 hover:underline" onClick={() => requestDeleteTrip(trip)}>Delete</button>
                  </div>
                  {expandedTripExpenses === trip.id && (
                    <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Expenses linked to {trip.trip_no}</p>
                      {tripExpenses.map((expense) => (
                        <div key={expense.id} className="rounded-md border border-slate-200 bg-slate-50 p-3">
                          <div className="flex justify-between gap-3">
                            <span className="font-medium text-slate-800">{expense.category}</span>
                            <span className="shrink-0 font-semibold text-slate-900">{formatAmount(expense.amount)}</span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">{expense.expense_date.slice(0, 10)} · {expense.vehicle_no ?? "No vehicle"}</p>
                          <p className="mt-1 text-xs text-slate-600">{expense.paid_by === "owner" ? "Business" : expense.paid_by} · {expense.payment_mode.replace(/_/g, " ")}</p>
                          {(expense.notes ?? expense.description) && <p className="mt-1 break-words text-sm text-slate-600">{expense.notes ?? expense.description}</p>}
                        </div>
                      ))}
                      {!tripExpenses.length && <p className="text-sm text-slate-500">No expenses linked to this trip.</p>}
                    </div>
                  )}
                </article>
              );
            })}
            {resource === "trips" && !trips.length && <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No trips yet.</p>}

            {resource === "expenses" && visibleExpenses.map((expense) => (
              <article key={expense.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-400">{expense.expense_date.slice(0, 10)}</p>
                    <p className="mt-0.5 truncate text-lg font-semibold text-slate-900">{expense.category}</p>
                  </div>
                  <p className="shrink-0 text-lg font-semibold text-slate-900">{formatAmount(expense.amount)}</p>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-4">
                  <div><p className="text-xs font-medium text-slate-400">Trip</p><p className="mt-1 text-sm font-medium text-slate-700">{expense.trip_no ?? "—"}</p></div>
                  <div><p className="text-xs font-medium text-slate-400">Vehicle</p><p className="mt-1 text-sm font-medium text-slate-700">{expense.vehicle_no ?? "—"}</p></div>
                  <div><p className="text-xs font-medium text-slate-400">Paid by</p><p className="mt-1 text-sm font-medium capitalize text-slate-700">{expense.paid_by === "owner" ? "Business" : expense.paid_by}</p></div>
                  <div><p className="text-xs font-medium text-slate-400">Payment method</p><p className="mt-1 text-sm font-medium capitalize text-slate-700">{expense.payment_mode.replace(/_/g, " ")}</p></div>
                  <div className="col-span-2"><p className="text-xs font-medium text-slate-400">Notes</p><p className="mt-1 break-words text-sm text-slate-700">{expense.notes ?? expense.description ?? "—"}</p></div>
                </div>
                <div className="mt-4 flex gap-4 border-t border-slate-100 pt-3 text-sm">
                  <button type="button" className="font-medium text-slate-700 hover:underline" onClick={() => beginEditExpense(expense)}>Edit</button>
                  <button type="button" className="font-medium text-red-700 hover:underline" onClick={() => requestDeleteRecord("expenses", expense.id, `${expense.category} expense`)}>Delete</button>
                </div>
              </article>
            ))}
            {resource === "expenses" && !expenses.length && <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No expenses yet.</p>}

            {resource === "maintenance" && maintenance.map((record) => (
              <article key={record.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-400">{record.vehicle_no}</p>
                    <p className="mt-0.5 truncate text-lg font-semibold capitalize text-slate-900">{record.maintenance_type.replace(/_/g, " ")}</p>
                  </div>
                  <Badge tone={record.status === "completed" ? "green" : "slate"}>{record.status.replace(/_/g, " ")}</Badge>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-4">
                  <div><p className="text-xs font-medium text-slate-400">Date</p><p className="mt-1 text-sm font-medium text-slate-700">{record.maintenance_date}</p></div>
                  <div><p className="text-xs font-medium text-slate-400">Cost</p><p className="mt-1 text-sm font-semibold text-slate-900">{formatAmount(record.cost)}</p></div>
                  <div className="col-span-2"><p className="text-xs font-medium text-slate-400">Description</p><p className="mt-1 break-words text-sm text-slate-700">{record.description ?? "—"}</p></div>
                </div>
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-sm">
                  <button type="button" className="font-medium text-slate-700 hover:underline" onClick={() => beginEditMaintenance(record)}>Edit</button>
                  <button type="button" className="font-medium text-red-700 hover:underline" onClick={() => requestDeleteRecord("maintenance", record.id, `${record.maintenance_type} maintenance record`)}>Delete</button>
                  {record.status === "in_progress" && <button type="button" className="font-medium text-emerald-700 hover:underline" onClick={async () => {
                    try {
                      await api.updateRentalMaintenanceStatus(record.id, "completed");
                      await load();
                    } catch (e) {
                      setError(e instanceof ApiError ? e.message : "Failed to complete maintenance.");
                    }
                  }}>Mark complete</button>}
                </div>
              </article>
            ))}
            {resource === "maintenance" && !maintenance.length && <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No maintenance records yet.</p>}

            {resource === "driver-payouts" && payouts.map((payout) => (
              <article key={payout.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-400">Driver payout</p>
                    <p className="mt-0.5 truncate text-lg font-semibold text-slate-900">{payout.driver_name}</p>
                  </div>
                  <p className="shrink-0 text-lg font-semibold text-slate-900">{formatAmount(payout.net_paid)}</p>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-4">
                  <div className="col-span-2"><p className="text-xs font-medium text-slate-400">Trips</p><p className="mt-1 break-words text-sm text-slate-700">{payout.trip_numbers?.join(", ") || "—"}</p></div>
                  <div className="col-span-2"><p className="text-xs font-medium text-slate-400">Period</p><p className="mt-1 text-sm text-slate-700">{payout.period_from} – {payout.period_to}</p></div>
                  <div><p className="text-xs font-medium text-slate-400">Base pay</p><p className="mt-1 text-sm text-slate-700">{formatAmount(payout.base_pay)}</p></div>
                  <div><p className="text-xs font-medium text-slate-400">Allowances</p><p className="mt-1 text-sm text-slate-700">{formatAmount(payout.trip_allowances)}</p></div>
                  <div><p className="text-xs font-medium text-slate-400">Advances</p><p className="mt-1 text-sm text-slate-700">{formatAmount(payout.advances_deducted)}</p></div>
                  <div><p className="text-xs font-medium text-slate-400">Paid on · method</p><p className="mt-1 text-sm text-slate-700">{payout.payment_date} · {payout.payment_mode.replace(/_/g, " ")}</p></div>
                </div>
                <div className="mt-4 flex gap-4 border-t border-slate-100 pt-3 text-sm">
                  <button type="button" className="font-medium text-slate-700 hover:underline" onClick={() => beginEditPayout(payout)}>Edit</button>
                  <button type="button" className="font-medium text-red-700 hover:underline" onClick={() => requestDeleteRecord("driver-payouts", payout.id, `${payout.driver_name} payout`)}>Delete</button>
                </div>
              </article>
            ))}
            {resource === "driver-payouts" && !payouts.length && <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No payouts yet.</p>}
          </div>
          <div className={`${tableWrapClass} hidden sm:block`}>
            {resource === "renters" && (
              <table className="w-full border-collapse text-sm">
                <thead><tr>{["Renter", "Phone", "Trips", "Balance Due", "Status", "Actions"].map((x) => <th key={x} className={thClass}>{x}</th>)}</tr></thead>
                <tbody>{renters.map((r) => <tr key={r.id}>
                  <td className={tdClass}>{r.name}</td><td className={tdClass}>{r.phone ?? "—"}</td>
                  <td className={tdClass}>{r.total_trips}</td><td className={tdClass}>{formatAmount(r.outstanding_balance)}</td>
                  <td className={tdClass}><Badge tone={r.do_not_rent ? "red" : "green"}>{r.do_not_rent ? "Do not rent" : "Allowed"}</Badge></td>
                  <td className={tdClass}>
                    <button type="button" className="mr-3 text-slate-700 hover:underline" onClick={() => beginEditRenter(r)}>Edit</button>
                    <button type="button" className="text-red-700 hover:underline" onClick={() => requestDeleteRecord("renters", r.id, r.name)}>Delete</button>
                  </td>
                </tr>)}
                {!renters.length && <tr><td className={tdClass} colSpan={6}>No renters yet.</td></tr>}</tbody>
              </table>
            )}
            {resource === "trips" && (
              <table className="w-full border-collapse text-sm">
                <thead><tr>{["Trip", "Renter", "Vehicle", "Dates", "Status", "Net payment", "Actions"].map((x) => <th key={x} className={thClass}>{x}</th>)}</tr></thead>
                <tbody>{trips.map((t) => <tr key={t.id}>
                  <td className={tdClass}>{t.trip_no}</td><td className={tdClass}>{t.renter_name}</td><td className={tdClass}>{t.vehicle_no}</td>
                  <td className={tdClass}>{new Date(t.starts_at).toLocaleDateString("en-IN")} – {new Date(t.expected_end_at).toLocaleDateString("en-IN")}</td>
                  <td className={tdClass}><Badge tone={t.status === "completed" ? "green" : t.status === "cancelled" ? "red" : "slate"}>{t.status}</Badge></td>
                  <td className={tdClass}>{formatAmount(t.net_profit)}</td><td className={tdClass}>
                    <button type="button" className="mr-2 text-emerald-700 hover:underline" onClick={() => setExpandedTripExpenses((current) => current === t.id ? null : t.id)}>
                      {expandedTripExpenses === t.id ? "Hide expenses" : "Expenses"}
                    </button>
                    <button type="button" className="mr-2 text-emerald-700 hover:underline" onClick={() => void openTripPayments(t)}>Payments</button>
                    {(t.status === "booked" || t.status === "ongoing" || t.status === "completed") && <button className="mr-2 text-slate-700" onClick={() => beginEditTrip(t)}>Edit</button>}
                    {t.status === "booked" && <button className="mr-2 text-emerald-700" onClick={() => updateTrip(t, "ongoing")}>Start</button>}
                    {t.status === "ongoing" && <button className="text-emerald-700" onClick={() => updateTrip(t, "completed")}>Complete</button>}
                    <button type="button" className="text-red-700" onClick={() => requestDeleteTrip(t)}>Delete</button>
                  </td>
                </tr>).flatMap((row, index) => {
                  const trip = trips[index];
                  if (expandedTripExpenses !== trip.id) return [row];
                  const tripExpenses = expenses.filter((expense) => expense.trip_id === trip.id);
                  return [
                    row,
                    <tr key={`${trip.id}-expenses`}>
                      <td colSpan={7} className="bg-slate-50 p-4">
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Expenses linked to {trip.trip_no}
                        </p>
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead><tr>{["Date", "Category", "Vehicle", "Paid by", "Payment method", "Notes", "Amount"].map((heading) => <th key={heading} className={thClass}>{heading}</th>)}</tr></thead>
                            <tbody>
                              {tripExpenses.map((expense) => (
                                <tr key={expense.id}>
                                  <td className={tdClass}>{expense.expense_date.slice(0, 10)}</td>
                                  <td className={tdClass}>{expense.category}</td>
                                  <td className={tdClass}>{expense.vehicle_no ?? "—"}</td>
                                  <td className={tdClass}>{expense.paid_by === "owner" ? "Business" : expense.paid_by}</td>
                                  <td className={tdClass}>{expense.payment_mode}</td>
                                  <td className={tdClass}>{expense.notes ?? expense.description ?? "—"}</td>
                                  <td className={tdClass}>{formatAmount(expense.amount)}</td>
                                </tr>
                              ))}
                              {!tripExpenses.length && <tr><td className={tdClass} colSpan={7}>No expenses linked to this trip.</td></tr>}
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>,
                  ];
                })}
                {!trips.length && <tr><td className={tdClass} colSpan={7}>No trips yet.</td></tr>}</tbody>
              </table>
            )}
            {resource === "expenses" && (
              <table className="w-full border-collapse text-sm">
                <thead><tr>{["Date", "Category", "Trip", "Vehicle", "Amount", "Paid by", "Payment method", "Notes", "Actions"].map((x) => <th key={x} className={thClass}>{x}</th>)}</tr></thead>
                <tbody>{visibleExpenses.map((e) => <tr key={e.id}>
                  <td className={tdClass}>{e.expense_date}</td><td className={tdClass}>{e.category}</td>
                  <td className={tdClass}>{e.trip_no ?? "—"}</td><td className={tdClass}>{e.vehicle_no ?? "—"}</td>
                  <td className={tdClass}>{formatAmount(e.amount)}</td><td className={tdClass}>{e.paid_by === "owner" ? "Business" : e.paid_by}</td>
                  <td className={tdClass}>{e.payment_mode}</td><td className={tdClass}>{e.notes ?? e.description ?? "—"}</td>
                  <td className={tdClass}>
                    <button type="button" className="mr-3 text-slate-700 hover:underline" onClick={() => beginEditExpense(e)}>Edit</button>
                    <button type="button" className="text-red-700 hover:underline" onClick={() => requestDeleteRecord("expenses", e.id, `${e.category} expense`)}>Delete</button>
                  </td>
                </tr>)}
                {!expenses.length && <tr><td className={tdClass} colSpan={9}>No expenses yet.</td></tr>}</tbody>
              </table>
            )}
            {resource === "maintenance" && (
              <table className="w-full border-collapse text-sm">
                <thead><tr>{["Vehicle", "Type", "Date", "Cost", "Status", "Description", "Actions"].map((x) => <th key={x} className={thClass}>{x}</th>)}</tr></thead>
                <tbody>{maintenance.map((m) => <tr key={m.id}><td className={tdClass}>{m.vehicle_no}</td><td className={tdClass}>{m.maintenance_type}</td><td className={tdClass}>{m.maintenance_date}</td><td className={tdClass}>{formatAmount(m.cost)}</td><td className={tdClass}>{m.status}</td><td className={tdClass}>{m.description ?? "—"}</td>
                  <td className={tdClass}>
                    <button type="button" className="mr-3 text-slate-700 hover:underline" onClick={() => beginEditMaintenance(m)}>Edit</button>
                    <button type="button" className="mr-3 text-red-700 hover:underline" onClick={() => requestDeleteRecord("maintenance", m.id, `${m.maintenance_type} maintenance record`)}>Delete</button>
                    {m.status === "in_progress" && <button type="button" className="text-emerald-700" onClick={async () => {
                    try {
                      await api.updateRentalMaintenanceStatus(m.id, "completed");
                      await load();
                    } catch (e) {
                      setError(e instanceof ApiError ? e.message : "Failed to complete maintenance.");
                    }
                  }}>Mark complete</button>}
                  </td>
                </tr>)}
                {!maintenance.length && <tr><td className={tdClass} colSpan={7}>No maintenance records yet.</td></tr>}</tbody>
              </table>
            )}
            {resource === "driver-payouts" && (
              <table className="w-full border-collapse text-sm">
                <thead><tr>{["Driver", "Trips", "Period", "Base pay", "Allowances", "Advances", "Net paid", "Date", "Mode", "Actions"].map((x) => <th key={x} className={thClass}>{x}</th>)}</tr></thead>
                <tbody>{payouts.map((p) => <tr key={p.id}><td className={tdClass}>{p.driver_name}</td><td className={tdClass}>{p.trip_numbers?.join(", ") || "—"}</td><td className={tdClass}>{p.period_from} – {p.period_to}</td><td className={tdClass}>{formatAmount(p.base_pay)}</td><td className={tdClass}>{formatAmount(p.trip_allowances)}</td><td className={tdClass}>{formatAmount(p.advances_deducted)}</td><td className={tdClass}>{formatAmount(p.net_paid)}</td><td className={tdClass}>{p.payment_date}</td><td className={tdClass}>{p.payment_mode}</td>
                  <td className={tdClass}>
                    <button type="button" className="mr-3 text-slate-700 hover:underline" onClick={() => beginEditPayout(p)}>Edit</button>
                    <button type="button" className="text-red-700 hover:underline" onClick={() => requestDeleteRecord("driver-payouts", p.id, `${p.driver_name} payout`)}>Delete</button>
                  </td>
                </tr>)}
                {!payouts.length && <tr><td className={tdClass} colSpan={10}>No payouts yet.</td></tr>}</tbody>
              </table>
            )}
          </div>
          {resource === "expenses" && expenses.length > EXPENSES_PER_PAGE && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-500">
                Showing {(currentExpensePage - 1) * EXPENSES_PER_PAGE + 1}–{Math.min(currentExpensePage * EXPENSES_PER_PAGE, expenses.length)} of {expenses.length}
              </p>
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" disabled={currentExpensePage <= 1} onClick={() => setExpensePage(currentExpensePage - 1)}>
                  Previous
                </Button>
                <span className="text-sm text-slate-600">Page {currentExpensePage} of {expensePageCount}</span>
                <Button type="button" variant="secondary" disabled={currentExpensePage >= expensePageCount} onClick={() => setExpensePage(currentExpensePage + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
          </>
        )}
      </div>
      <ConfirmDialog
        open={!!recordToDelete}
        title={`Delete ${recordToDelete?.resource === "driver-payouts" ? "payout" : recordToDelete?.resource === "maintenance" ? "maintenance record" : recordToDelete?.resource === "expenses" ? "expense" : "renter"}?`}
        message={deleteError ?? `This will permanently delete "${recordToDelete?.label}". This cannot be undone. Records linked to trip history may be protected.`}
        confirmLabel="Delete"
        danger
        busy={deleteSaving}
        onConfirm={confirmDeleteRecord}
        onCancel={() => {
          if (!deleteSaving) {
            setRecordToDelete(null);
            setDeleteError(null);
          }
        }}
      />
      {editingTripId && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) cancelEditTrip();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-trip-title"
            className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white p-5 shadow-2xl sm:p-7"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="edit-trip-title" className="text-lg font-semibold text-slate-900">Edit Trip</h2>
                <p className="mt-1 text-sm text-slate-500">Update trip details and save your changes.</p>
              </div>
              <button
                type="button"
                aria-label="Close edit trip dialog"
                disabled={saving}
                onClick={cancelEditTrip}
                className="cursor-pointer rounded p-1 text-xl leading-none text-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                ×
              </button>
            </div>
            {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
            <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {renderResourceFields("trips")}
              <div className="col-span-full flex justify-end gap-2 border-t border-slate-200 pt-4">
                <Button type="button" variant="secondary" disabled={saving} onClick={cancelEditTrip}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Update trip"}</Button>
              </div>
            </form>
          </section>
        </div>,
        document.body,
      )}
      {tripToDelete && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deleteTripSaving) setTripToDelete(null);
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-trip-title"
            aria-describedby="delete-trip-description"
            className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl sm:p-7"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <h2 id="delete-trip-title" className="text-lg font-semibold text-slate-900">Delete completed trip?</h2>
            <p id="delete-trip-description" className="mt-2 text-sm text-slate-600">
              Trip <strong>{tripToDelete.trip_no}</strong> for {tripToDelete.renter_name} will be permanently deleted. This cannot be undone.
            </p>
            <p className="mt-2 text-sm text-slate-500">
              Trips with linked expenses, driver payouts, or renter payments cannot be deleted.
            </p>
            {deleteTripError && <p role="alert" className="mt-4 text-sm text-red-600">{deleteTripError}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <Button type="button" variant="secondary" disabled={deleteTripSaving} onClick={() => setTripToDelete(null)}>Cancel</Button>
              <Button type="button" variant="danger" disabled={deleteTripSaving} onClick={confirmDeleteTrip}>
                {deleteTripSaving ? "Deleting…" : "Delete trip"}
              </Button>
            </div>
          </section>
        </div>,
        document.body,
      )}
      {paymentTrip && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !paymentSaving) setPaymentTrip(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="trip-payments-title"
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-5 shadow-2xl sm:p-7"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="trip-payments-title" className="text-lg font-semibold text-slate-900">
                  Payments for {paymentTrip.trip_no}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {paymentTrip.renter_name} · Payments update the amount received; business-paid trip expenses reduce the net payment.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close trip payments"
                disabled={paymentSaving}
                onClick={() => setPaymentTrip(null)}
                className="cursor-pointer rounded p-1 text-xl leading-none text-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                ×
              </button>
            </div>
            {paymentError && <p role="alert" className="mt-4 text-sm text-red-600">{paymentError}</p>}
            {Number(paymentTrip.balance_due) > 0 ? <Card>
              <h3 className="mb-3 text-sm font-semibold text-slate-700">Record a payment received</h3>
              <form onSubmit={submitTripPayment} className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium text-slate-700">
                  <span className="mb-1.5 block">Amount (₹)</span>
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={paymentForm.amount}
                    onChange={(event) => setPaymentForm((current) => ({ ...current, amount: event.target.value }))}
                    className={inputClass}
                  />
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  <span className="mb-1.5 block">Payment date</span>
                  <input
                    required
                    type="date"
                    value={paymentForm.paymentDate}
                    onChange={(event) => setPaymentForm((current) => ({ ...current, paymentDate: event.target.value }))}
                    className={inputClass}
                  />
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  <span className="mb-1.5 block">Payment method</span>
                  <select
                    value={paymentForm.paymentMode}
                    onChange={(event) => setPaymentForm((current) => ({ ...current, paymentMode: event.target.value as RentalTripPayment["payment_mode"] }))}
                    className={inputClass}
                  >
                    {[
                      ["cash", "Cash"],
                      ["upi", "UPI"],
                      ["bank_transfer", "Bank transfer"],
                      ["cheque", "Cheque"],
                      ["card", "Card"],
                      ["other", "Other"],
                    ].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  <span className="mb-1.5 block">Reference number (optional)</span>
                  <input
                    value={paymentForm.referenceNo}
                    onChange={(event) => setPaymentForm((current) => ({ ...current, referenceNo: event.target.value }))}
                    className={inputClass}
                  />
                </label>
                <label className="block text-sm font-medium text-slate-700 sm:col-span-2">
                  <span className="mb-1.5 block">Notes (optional)</span>
                  <input
                    value={paymentForm.notes}
                    onChange={(event) => setPaymentForm((current) => ({ ...current, notes: event.target.value }))}
                    className={inputClass}
                  />
                </label>
                <div className="flex justify-end sm:col-span-2">
                  <Button type="submit" disabled={paymentSaving}>
                    {paymentSaving ? "Recording…" : "Record payment"}
                  </Button>
                </div>
              </form>
            </Card> : <p className="mt-4 rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">This trip is fully paid.</p>}
            <h3 className="mb-2 mt-5 text-sm font-semibold text-slate-700">Payment history</h3>
            {paymentLoading ? <p className="text-sm text-slate-500">Loading payments…</p> : (
              <>
              <div className="space-y-3 sm:hidden">
                {tripPayments.map((payment) => (
                  <article key={payment.id} className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div><p className="text-xs text-slate-500">{payment.payment_date.slice(0, 10)}</p><p className="mt-0.5 font-medium capitalize text-slate-800">{payment.payment_mode.replace(/_/g, " ")}</p></div>
                      <p className="shrink-0 font-semibold text-slate-900">{formatAmount(payment.amount)}</p>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                      <div><p className="text-xs text-slate-500">Reference</p><p className="mt-1 break-words text-slate-700">{payment.reference_no || "—"}</p></div>
                      <div><p className="text-xs text-slate-500">Notes</p><p className="mt-1 break-words text-slate-700">{payment.notes || "—"}</p></div>
                    </div>
                  </article>
                ))}
                {!tripPayments.length && <p className="text-sm text-slate-500">No payments recorded for this trip yet.</p>}
              </div>
              <div className={`${tableWrapClass} hidden sm:block`}>
                <table className="w-full border-collapse text-sm">
                  <thead><tr>{["Date", "Amount", "Method", "Reference", "Notes"].map((heading) => <th key={heading} className={thClass}>{heading}</th>)}</tr></thead>
                  <tbody>
                    {tripPayments.map((payment) => (
                      <tr key={payment.id}>
                        <td className={tdClass}>{payment.payment_date.slice(0, 10)}</td>
                        <td className={tdClass}>{formatAmount(payment.amount)}</td>
                        <td className={tdClass}>{payment.payment_mode.replace(/_/g, " ")}</td>
                        <td className={tdClass}>{payment.reference_no || "—"}</td>
                        <td className={tdClass}>{payment.notes || "—"}</td>
                      </tr>
                    ))}
                    {!tripPayments.length && <tr><td className={tdClass + " text-center text-slate-400"} colSpan={5}>No payments recorded for this trip yet.</td></tr>}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </section>
        </div>,
        document.body,
      )}
      {createTripOpen && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !createTripSaving && !quickCreate) setCreateTripOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-trip-title"
            className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white p-5 shadow-2xl sm:p-7"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="create-trip-title" className="text-lg font-semibold text-slate-900">Record Completed Trip</h2>
                <p className="mt-1 text-sm text-slate-500">Paid trips are recorded as received; unpaid trips remain due. The trip will be selected for this expense.</p>
              </div>
              <button
                type="button"
                aria-label="Close create trip dialog"
                disabled={createTripSaving}
                onClick={() => setCreateTripOpen(false)}
                className="cursor-pointer rounded p-1 text-xl leading-none text-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                ×
              </button>
            </div>
            {createTripError && <p role="alert" className="mt-4 text-sm text-red-600">{createTripError}</p>}
            <form onSubmit={submitCreateTrip} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(([
                { key: "renterId", label: "Renter", entity: "renter" as const, options: renters.map((renter) => [renter.id, `${renter.name}${renter.do_not_rent ? " (do not rent)" : ""}`] as [string, string]) },
                { key: "vehicleId", label: "Vehicle", entity: "vehicle" as const, options: vehicles.map((vehicle) => [vehicle.id, `${vehicle.vehicleNo}${vehicle.name ? ` · ${vehicle.name}` : ""}`] as [string, string]) },
                { key: "driverId", label: "Driver", entity: "driver" as const, options: drivers.map((driver) => [driver.id, driver.name] as [string, string]) },
              ]) as { key: NewTripEntityField; label: string; entity: QuickCreateEntity; options: [string, string][] }[]).map(({ key, label, entity, options }) => (
                <div key={key} className="block text-sm font-medium text-slate-700">
                  <label htmlFor={`new-trip-${key}`} className="mb-1.5 block">{label}{key !== "driverId" || newTripForm.selfDrive !== "true" ? " *" : ""}</label>
                  <div className="flex items-start gap-2">
                    <SearchableSelect
                      id={`new-trip-${key}`}
                      value={newTripForm[key]}
                      options={options}
                      placeholder={`Search ${label.toLowerCase()}…`}
                      disabled={key === "driverId" && newTripForm.selfDrive === "true"}
                      required={key !== "driverId" || newTripForm.selfDrive !== "true"}
                      onChange={(value) => setNewTripField(key, value)}
                    />
                    <button
                      type="button"
                      aria-label={`Add new ${entity}`}
                      disabled={key === "driverId" && newTripForm.selfDrive === "true"}
                      onClick={() => openQuickCreate(entity)}
                      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border border-[var(--color-border)] bg-[var(--color-paper-light)] text-[var(--color-ink-soft)] hover:border-[var(--color-accent)] hover:text-[var(--color-ink)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5" aria-hidden="true">
                        <path fillRule="evenodd" d="M10 3a1 1 0 0 1 1 1v5h5a1 1 0 1 1 0 2h-5v5a1 1 0 1 1-2 0v-5H4a1 1 0 1 1 0-2h5V4a1 1 0 0 1 1-1Z" clipRule="evenodd" />
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
              <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
                <input type="checkbox" checked={newTripForm.selfDrive === "true"} onChange={(event) => setNewTripField("selfDrive", String(event.target.checked))} />
                Self-drive
              </label>
              {([
                ["pickupLocation", "Pickup location", "text"],
                ["destination", "Destination", "text"],
                ["startsAt", "Start date and time", "datetime-local"],
                ["expectedEndAt", "Trip end", "datetime-local"],
                ["finalAmount", "Final amount (₹)", "number"],
                ["notes", "Trip notes", "text"],
              ] as const).map(([key, label, type]) => {
                if (type === "datetime-local") {
                  return (
                    <div key={key} className="block text-sm font-medium text-slate-700">
                      <span className="mb-1.5 block">{label} *</span>
                      <DateTimePicker
                        required
                        value={newTripForm[key]}
                        onChange={(value) => setNewTripField(key, value)}
                      />
                    </div>
                  );
                }
                return (
                  <label key={key} className="block text-sm font-medium text-slate-700">
                    <span className="mb-1.5 block">{label}{key === "finalAmount" ? " *" : ""}</span>
                    <input
                      required={key === "finalAmount"}
                      type={type}
                      min={type === "number" ? "0" : undefined}
                      step={type === "number" ? "0.01" : undefined}
                      value={newTripForm[key]}
                      onChange={(event) => setNewTripField(key, event.target.value)}
                      className={inputClass}
                    />
                  </label>
                );
              })}
              <label className="block text-sm font-medium text-slate-700">
                <span className="mb-1.5 block">Payment status *</span>
                <select
                  required
                  value={newTripForm.paymentStatus}
                  onChange={(event) => setNewTripField("paymentStatus", event.target.value)}
                  className={inputClass}
                >
                  <option value="paid">Paid</option>
                  <option value="unpaid">Unpaid</option>
                </select>
              </label>
              {newTripForm.paymentStatus === "paid" && (
                <label className="block text-sm font-medium text-slate-700">
                  <span className="mb-1.5 block">Payment date *</span>
                  <input
                    required
                    type="date"
                    value={newTripForm.paymentDate}
                    onChange={(event) => setNewTripField("paymentDate", event.target.value)}
                    className={inputClass}
                  />
                </label>
              )}
              {newTripForm.paymentStatus === "paid" && <label className="block text-sm font-medium text-slate-700">
                <span className="mb-1.5 block">Payment mode</span>
                <select
                  value={newTripForm.paymentMode}
                  onChange={(event) => setNewTripField("paymentMode", event.target.value)}
                  className={inputClass}
                >
                  {[
                    ["cash", "Cash"],
                    ["upi", "UPI"],
                    ["bank_transfer", "Bank transfer"],
                    ["cheque", "Cheque"],
                    ["card", "Card"],
                    ["other", "Other"],
                  ].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>}
              <div className="col-span-full flex justify-end gap-2 border-t border-slate-200 pt-4">
                <Button type="button" variant="secondary" disabled={createTripSaving} onClick={() => setCreateTripOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createTripSaving}>{createTripSaving ? "Saving…" : "Save completed trip"}</Button>
              </div>
            </form>
          </section>
        </div>,
        document.body,
      )}
      {quickCreate && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !quickSaving) setQuickCreate(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-create-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 shadow-2xl sm:p-7"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="quick-create-title" className="text-lg font-semibold text-slate-900">
                  Add {quickCreate === "renter" ? "Renter" : quickCreate === "vehicle" ? "Vehicle" : "Driver"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">This will also be available in its main list.</p>
              </div>
              <button
                type="button"
                aria-label="Close create dialog"
                disabled={quickSaving}
                onClick={() => setQuickCreate(null)}
                className="cursor-pointer rounded p-1 text-xl leading-none text-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                ×
              </button>
            </div>
            {quickError && <p role="alert" className="mt-4 text-sm text-red-600">{quickError}</p>}
            <form onSubmit={submitQuickCreate} className="mt-5 grid gap-4 sm:grid-cols-2">
              {quickCreate === "renter" && (
                <>
                  <label className="block text-sm font-medium text-slate-700 sm:col-span-2">
                    Renter name *
                    <input required minLength={2} autoFocus value={quickForm.name} onChange={(e) => setQuickField("name", e.target.value)} className={`${inputClass} mt-1.5`} />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">
                    Phone
                    <input type="tel" value={quickForm.phone} onChange={(e) => setQuickField("phone", e.target.value)} className={`${inputClass} mt-1.5`} />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">
                    Alternate phone
                    <input type="tel" value={quickForm.alternatePhone} onChange={(e) => setQuickField("alternatePhone", e.target.value)} className={`${inputClass} mt-1.5`} />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">
                    Type
                    <select value={quickForm.renterType} onChange={(e) => setQuickField("renterType", e.target.value)} className={`${inputClass} mt-1.5`}>
                      <option value="individual">Individual</option>
                      <option value="company">Company</option>
                    </select>
                  </label>
                  <label className="block text-sm font-medium text-slate-700">
                    Address
                    <input value={quickForm.address} onChange={(e) => setQuickField("address", e.target.value)} className={`${inputClass} mt-1.5`} />
                  </label>
                </>
              )}
              {quickCreate === "vehicle" && (
                <>
                  <label className="block text-sm font-medium text-slate-700">
                    Vehicle number *
                    <input required autoFocus value={quickForm.vehicleNo} onChange={(e) => setQuickField("vehicleNo", e.target.value)} className={`${inputClass} mt-1.5`} />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">
                    Vehicle name
                    <input value={quickForm.vehicleName} onChange={(e) => setQuickField("vehicleName", e.target.value)} className={`${inputClass} mt-1.5`} />
                  </label>
                  <label className="block text-sm font-medium text-slate-700 sm:col-span-2">
                    Load capacity
                    <input value={quickForm.loadCapacity} onChange={(e) => setQuickField("loadCapacity", e.target.value)} className={`${inputClass} mt-1.5`} />
                  </label>
                </>
              )}
              {quickCreate === "driver" && (
                <>
                  <label className="block text-sm font-medium text-slate-700">
                    Driver name *
                    <input required autoFocus value={quickForm.name} onChange={(e) => setQuickField("name", e.target.value)} className={`${inputClass} mt-1.5`} />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">
                    Phone
                    <input type="tel" value={quickForm.phone} onChange={(e) => setQuickField("phone", e.target.value)} className={`${inputClass} mt-1.5`} />
                  </label>
                  <label className="block text-sm font-medium text-slate-700 sm:col-span-2">
                    Licence number
                    <input value={quickForm.licenceNo} onChange={(e) => setQuickField("licenceNo", e.target.value)} className={`${inputClass} mt-1.5`} />
                  </label>
                </>
              )}
              <div className="col-span-full flex justify-end gap-2 border-t border-slate-200 pt-4">
                <Button type="button" variant="secondary" disabled={quickSaving} onClick={() => setQuickCreate(null)}>Cancel</Button>
                <Button type="submit" disabled={quickSaving}>{quickSaving ? "Saving…" : "Add and select"}</Button>
              </div>
            </form>
          </section>
        </div>,
        document.body,
      )}
    </AppShell>
  );
}
