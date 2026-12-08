"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, TenantSummary } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAppUser } from "@/lib/AppUserContext";

const fields: { key: keyof TenantSummary; label: string; type?: string; placeholder?: string }[] = [
  { key: "name",            label: "Company Name",       placeholder: "Khushal Agro Mall" },
  { key: "legalName",       label: "Legal Company Name", placeholder: "Khushal Agro Mall" },
  { key: "address",         label: "Address",            placeholder: "Full address" },
  { key: "contactPhone",    label: "Contact Phone",      placeholder: "9876543210" },
  { key: "contactEmail",    label: "Email",              type: "email", placeholder: "info@company.com" },
  { key: "pan",             label: "PAN",                placeholder: "ABCDE1234F" },
  { key: "gstin",           label: "GSTIN",              placeholder: "27ABCDE1234F1Z5" },
  { key: "fssaiNo",         label: "FSSAI Number",        placeholder: "21521179000840" },
  { key: "bankName",        label: "Bank Name",          placeholder: "State Bank of India" },
  { key: "bankAccount",     label: "Bank Account No.",   placeholder: "1234567890" },
  { key: "bankIfsc",        label: "Bank IFSC",          placeholder: "SBIN0001234" },
  { key: "bankUpi",         label: "UPI ID",             placeholder: "business@upi" },
  { key: "invoicePrefix",   label: "Invoice Prefix",     placeholder: "INV-" },
  { key: "termsConditions", label: "Terms & Conditions", placeholder: "e.g. Payment due within 30 days" },
];

function ImageUploadField({
  label, value, onChange,
}: { label: string; value?: string; onChange: (dataUrl: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onChange(reader.result as string);
    reader.readAsDataURL(file);
  }

  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-slate-700">{label}</label>
      <div className="flex items-center gap-3">
        {value && (
          <img src={value} alt={label} className="h-14 w-auto rounded border border-slate-200 object-contain" />
        )}
        <button type="button" onClick={() => inputRef.current?.click()}
          className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
          {value ? "Change image" : "Upload image"}
        </button>
        {value && (
          <button type="button" onClick={() => onChange("")}
            className="cursor-pointer text-sm text-red-500 hover:underline">Remove</button>
        )}
      </div>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      <p className="mt-1 text-xs text-slate-400">PNG, JPG or SVG · max 200 KB recommended</p>
    </div>
  );
}

export default function CompanySettingsPage() {
  const router = useRouter();
  const { me, companies, setMe, setCompanies } = useAppUser();
  const [form, setForm] = useState<Partial<TenantSummary>>({});
  const [saving, setSaving] = useState(false);
  const [disabling, setDisabling] = useState(false);
  const [confirmingDisable, setConfirmingDisable] = useState(false);
  const [switchingTenantId, setSwitchingTenantId] = useState<string | null>(null);
  const [saved, setSaved]   = useState(false);
  const [error, setError]   = useState<string | null>(null);
  const isRental = form.businessType === "vehicle_rental";

  useEffect(() => {
    api.getMyTenant().then((t) => setForm(t));
  }, []);

  function set(key: keyof TenantSummary, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(false);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await api.updateMyTenant(form);
      setSaved(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCompanyChange(tenantId: string) {
    if (!me || tenantId === me.tenantId || switchingTenantId) return;
    setSwitchingTenantId(tenantId);
    try {
      const { user } = await api.switchCompany(tenantId);
      setMe(user);
      router.push("/dashboard");
    } catch {
      const params = new URLSearchParams({ email: me.email, tenantId });
      router.push(`/login?${params.toString()}`);
    }
  }

  async function handleDisable() {
    setDisabling(true);
    setError(null);
    try {
      await api.disableMyTenant();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to disable company.");
      setDisabling(false);
      setConfirmingDisable(false);
      return;
    }

    try {
      await api.logout();
    } catch {
      // The disabled-company guard rejects this session even if cookie cleanup fails.
    } finally {
      setMe(null);
      setCompanies([]);
      router.replace("/login");
    }
  }

  return (
    <AppShell title="Company Settings">
      <div className="mx-auto max-w-6xl">
        <div className="mb-4 flex justify-end">
          <a href="/register"
            className="rounded-lg border border-emerald-600 px-3 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50">
            + Add Business
          </a>
        </div>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
          <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-6 text-sm font-semibold uppercase tracking-wide text-slate-500">Business Details</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              {fields.filter(({ key }) => !(isRental && key === "fssaiNo")).map(({ key, label, type, placeholder }) => (
                key === "termsConditions" ? (
                  <div key={key} className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">{label}</label>
                    <textarea rows={3} value={(form[key] as string) ?? ""} placeholder={placeholder}
                      onChange={(e) => set(key, e.target.value)}
                      className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" />
                  </div>
                ) : (
                  <div key={key}>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">{label}</label>
                    <input type={type ?? "text"} value={(form[key] as string) ?? ""} placeholder={placeholder}
                      onChange={(e) => set(key, e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" />
                  </div>
                )
              ))}
            </div>

            <div className="mt-6 grid gap-5 border-t border-slate-100 pt-5 sm:grid-cols-2">
              <ImageUploadField
                label="Company Logo (shown on bills)"
                value={form.logoUrl}
                onChange={(v) => { setForm((f) => ({ ...f, logoUrl: v })); setSaved(false); }}
              />
              <ImageUploadField
                label="Authorized Signature (shown on bills)"
                value={form.signatureUrl}
                onChange={(v) => { setForm((f) => ({ ...f, signatureUrl: v })); setSaved(false); }}
              />
            </div>

            {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
            {saved && <p className="mt-4 text-sm text-emerald-600">Settings saved successfully.</p>}

            <button type="submit" disabled={saving}
              className="mt-6 w-full cursor-pointer rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? "Saving…" : "Save Settings"}
            </button>
          </form>

          <div className="space-y-6">
            <aside className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">Your Companies</h2>
              {companies.length ? (
                <ul className="divide-y divide-slate-100">
                  {companies.map((company) => {
                    const isCurrent = company.tenantId === me?.tenantId;
                    return (
                      <li key={company.tenantId} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-800">{company.companyName}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {company.businessType === "vehicle_rental" ? "Rental" : "Retail"} · {company.role}
                          </p>
                        </div>
                        {isCurrent ? (
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">Current</span>
                        ) : (
                          <button
                            type="button"
                            disabled={switchingTenantId !== null}
                            onClick={() => void handleCompanyChange(company.tenantId)}
                            className="shrink-0 cursor-pointer text-sm font-medium text-emerald-700 hover:underline disabled:cursor-wait disabled:opacity-50"
                          >
                            {switchingTenantId === company.tenantId ? "Switching…" : "Switch"}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">No companies available for this account.</p>
              )}
            </aside>

            {me?.role === "owner" && (
              <section className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-red-700">Disable company</h2>
                <p className="mt-2 text-sm text-slate-600">
                  Disabling blocks access for everyone in this company, including you. Only a superadmin can restore access.
                </p>
                <button type="button" disabled={disabling || saving}
                  onClick={() => { setError(null); setConfirmingDisable(true); }}
                  className="mt-4 cursor-pointer rounded-lg border border-red-600 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50">
                  Disable Company
                </button>
              </section>
            )}
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={confirmingDisable}
        title="Disable this company?"
        message="All company users, including you, will lose access. Only a superadmin can reactivate the company."
        confirmLabel={disabling ? "Disabling…" : "Disable company"}
        cancelLabel="Cancel"
        danger
        busy={disabling}
        onConfirm={handleDisable}
        onCancel={() => setConfirmingDisable(false)}
      />
    </AppShell>
  );
}
