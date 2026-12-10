"use client";

import { useEffect, useRef, useState } from "react";
import { api, ApiError, Driver } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { RetailSectionTabs } from "@/components/RetailSectionTabs";
import { CardDataLoading } from "@/components/ui/CardDataLoading";
import { TableDataLoading } from "@/components/ui/TableDataLoading";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ActionsMenu, ActionsMenuItem } from "@/components/ui/ActionsMenu";
import { EditIcon, DeleteIcon, RestoreIcon } from "@/components/ui/icons";
import { inputClass, tableWrapClass, tdClass, thClass } from "@/components/ui/styles";
import { PhoneInput, withPrefix, stripPrefix } from "@/components/PhoneInput";
import { useAppUser } from "@/lib/AppUserContext";
import { RentalSectionTabs } from "@/components/RentalSectionTabs";

export function DriversClient({ initialDrivers }: { initialDrivers: Driver[] }) {
  const { me } = useAppUser();
  const rentalBusiness = me?.businessType === "vehicle_rental";
  const cachedDrivers = api.getCachedDrivers();
  const [drivers, setDrivers] = useState<Driver[]>(cachedDrivers ?? initialDrivers);
  const [loading, setLoading] = useState(cachedDrivers === null && initialDrivers.length === 0);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState({ name: "", licenceNo: "", phone: "" });
  const [deleteTarget, setDeleteTarget] = useState<Driver | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    api.listDrivers()
      .then((records) => {
        if (active) setDrivers(records);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Failed to load drivers.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  function load() {
    setLoading(true);
    setError(null);
    api.listDrivers().then(setDrivers)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load drivers."))
      .finally(() => setLoading(false));
  }

  function resetForm() {
    setForm({ name: "", licenceNo: "", phone: "" });
    setEditingId(null);
  }

  function beginEdit(driver: Driver) {
    setForm({ name: driver.name, licenceNo: driver.licenceNo ?? "", phone: driver.phone ? stripPrefix(driver.phone) : "" });
    setEditingId(driver.id);
    setFormOpen(true);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const dto = {
        name: form.name,
        licenceNo: form.licenceNo || undefined,
        phone: form.phone ? withPrefix(form.phone) : undefined,
      };
      if (editingId) await api.updateDriver(editingId, dto);
      else await api.createDriver(dto);
      resetForm();
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `Failed to ${editingId ? "update" : "add"} driver.`);
    } finally {
      setCreating(false);
    }
  }

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteDriver(deleteTarget.id);
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `Failed to ${deleteTarget.canDelete ? "delete" : "deactivate"} driver.`);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  async function handleReactivate(driver: Driver) {
    try {
      await api.reactivateDriver(driver.id);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to reactivate driver.");
    }
  }

  function menuItems(driver: Driver): ActionsMenuItem[] {
    return [
      { key: "edit", label: "Edit", icon: EditIcon, onClick: () => beginEdit(driver) },
      driver.isActive
        ? { key: "deactivate", label: driver.canDelete ? "Delete" : "Deactivate", icon: DeleteIcon, tone: "danger", onClick: () => setDeleteTarget(driver) }
        : { key: "reactivate", label: "Reactivate", icon: RestoreIcon, onClick: () => handleReactivate(driver) },
    ];
  }

  return (
    <AppShell title={rentalBusiness ? "People" : "Parties"}>
      <div className="flex flex-col gap-6">
        {rentalBusiness && <RentalSectionTabs section="people" active="drivers" />}
        {!rentalBusiness && <RetailSectionTabs section="parties" />}
        <Card>
          <button
            type="button"
            onClick={() => setFormOpen((o) => !o)}
            className="flex w-full cursor-pointer items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500 sm:cursor-default"
          >
            <span>{editingId ? "Edit Driver" : "Add Driver"}</span>
            <svg className={`h-4 w-4 text-emerald-600 transition-transform sm:hidden ${formOpen ? "rotate-45" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" d="M12 5v14M5 12h14"/></svg>
          </button>
          <div
            ref={formRef}
            className={`grid overflow-hidden transition-[grid-template-rows] duration-[375ms] ease-in-out sm:grid-rows-[1fr] ${formOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
          >
          <div className="min-h-0">
          <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Driver Name *</label>
              <input required value={form.name} onChange={(e) => set("name", e.target.value)}
                placeholder="e.g. Ramesh Kumar" className={inputClass} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Driving Licence No.</label>
              <input value={form.licenceNo} onChange={(e) => set("licenceNo", e.target.value)}
                placeholder="MH12 20230012345" className={inputClass} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Contact Number</label>
              <PhoneInput value={form.phone} onChange={(v) => set("phone", v)} />
            </div>
            <div className="flex items-end justify-end gap-2 sm:col-span-2 lg:col-span-1">
              {editingId && <Button type="button" variant="secondary" onClick={resetForm}>Cancel</Button>}
              <Button type="submit" disabled={creating} className="whitespace-nowrap">
                {creating ? "Saving…" : editingId ? "Save Driver" : "Add Driver"}
              </Button>
            </div>
          </form>
          </div>
          </div>
        </Card>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-col gap-3 sm:hidden">
          {loading ? <CardDataLoading /> : drivers.map((driver) => (
            <article key={driver.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400">Driver</p>
                  <p className="mt-0.5 truncate text-lg font-semibold text-slate-900">{driver.name}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge tone={driver.isActive ? "green" : "slate"}>{driver.isActive ? "Active" : "Inactive"}</Badge>
                  <ActionsMenu items={menuItems(driver)} />
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400">Driving licence</p>
                  <p className="mt-1 truncate text-sm font-semibold text-slate-700">{driver.licenceNo ?? "—"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400">Contact number</p>
                  <p className="mt-1 truncate text-sm font-semibold text-slate-700">{driver.phone ? stripPrefix(driver.phone) : "—"}</p>
                </div>
              </div>
            </article>
          ))}
          {!loading && !error && drivers.length === 0 && <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">No drivers added yet.</p>}
        </div>

        <div className={`${tableWrapClass} hidden sm:block`}>
          {loading ? <TableDataLoading /> : (
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className={thClass}>Driver Name</th>
                  <th className={thClass}>Driving Licence</th>
                  <th className={thClass}>Contact Number</th>
                  <th className={thClass}>Status</th>
                  <th className={thClass}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {drivers.length === 0 && !error && (
                  <tr><td colSpan={5} className={tdClass + " text-center text-slate-400"}>No drivers added yet.</td></tr>
                )}
                {drivers.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className={tdClass + " font-medium"}>{d.name}</td>
                    <td className={tdClass}>{d.licenceNo ?? "—"}</td>
                    <td className={tdClass}>{d.phone ? stripPrefix(d.phone) : "—"}</td>
                    <td className={tdClass}><Badge tone={d.isActive ? "green" : "slate"}>{d.isActive ? "Active" : "Inactive"}</Badge></td>
                    <td className={tdClass}>
                      <ActionsMenu items={menuItems(d)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title={deleteTarget?.canDelete ? "Delete driver?" : "Deactivate driver?"}
        message={deleteTarget?.canDelete
          ? `This will permanently delete "${deleteTarget?.name}". This cannot be undone.`
          : `"${deleteTarget?.name}" is used on past invoices, so they will be deactivated instead — hidden from new invoices, but kept on past invoices.`}
        confirmLabel={deleteTarget?.canDelete ? "Delete" : "Deactivate"}
        danger
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
