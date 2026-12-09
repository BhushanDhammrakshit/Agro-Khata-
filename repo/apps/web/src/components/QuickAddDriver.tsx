"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { api, Driver } from "@/lib/api";
import { inputClass } from "@/components/ui/styles";
import { PhoneInput, withPrefix } from "@/components/PhoneInput";

interface Props {
  initialName?: string;
  onCreated: (driver: Driver) => void;
}

export function QuickAddDriverButton({ initialName = "", onCreated }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [licenceNo, setLicenceNo] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const driver = await api.createDriver({
        name: name.trim(),
        phone: phone ? withPrefix(phone) : undefined,
        licenceNo: licenceNo.trim() || undefined,
      });
      onCreated(driver);
      setOpen(false);
      setName("");
      setPhone("");
      setLicenceNo("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to add driver.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label="Add driver"
        title="Add driver"
        onClick={() => {
          setName(initialName.trim());
          setError(null);
          setOpen(true);
        }}
        className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-emerald-600 bg-emerald-600 text-xl font-medium leading-none text-white transition hover:bg-emerald-700"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5" aria-hidden="true">
          <path strokeLinecap="round" d="M12 5v14M5 12h14" />
        </svg>
      </button>

      {open && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget && !creating) setOpen(false); }}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="quick-add-driver-title"
            className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="quick-add-driver-title" className="text-lg font-semibold text-slate-900">Add driver</h2>
                <p className="mt-1 text-sm text-slate-500">Enter the driver details to attach them to this invoice.</p>
              </div>
              <button type="button" aria-label="Close dialog" disabled={creating} onClick={() => setOpen(false)}
                className="rounded-md p-1 text-xl leading-none text-slate-500 hover:bg-slate-100 disabled:opacity-50">×</button>
            </div>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                Driver name *
                <input required autoFocus value={name} onChange={(e) => setName(e.target.value)}
                  className={inputClass} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                Contact number
                <PhoneInput value={phone} onChange={setPhone} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                Licence number
                <input value={licenceNo} onChange={(e) => setLicenceNo(e.target.value)}
                  className={inputClass} />
              </label>
              {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
              <div className="mt-1 flex justify-end gap-2">
                <button type="button" disabled={creating} onClick={() => setOpen(false)}
                  className="min-h-10 cursor-pointer rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                  Cancel
                </button>
                <button type="submit" disabled={creating}
                  className="min-h-10 cursor-pointer rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
                  {creating ? "Adding…" : "Add driver"}
                </button>
              </div>
            </form>
          </section>
        </div>,
        document.body,
      )}
    </>
  );
}
