"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, Party, PartyType } from "@/lib/api";
import { inputClass } from "@/components/ui/styles";
import { PhoneInput, withPrefix } from "@/components/PhoneInput";
import { useFloatingPosition } from "@/lib/use-floating-position";

interface PartyForm {
  name: string;
  phone: string;
  email: string;
  gstin: string;
  pan: string;
  address: string;
  bankName: string;
  bankAccount: string;
  bankIfsc: string;
}

const emptyPartyForm: PartyForm = {
  name: "",
  phone: "",
  email: "",
  gstin: "",
  pan: "",
  address: "",
  bankName: "",
  bankAccount: "",
  bankIfsc: "",
};

interface Props {
  partyType: PartyType;
  parties: Party[];
  value: string;
  onChange: (partyId: string) => void;
  onPartyCreated: (party: Party) => void;
  placeholder?: string;
}

export function PartyCombobox({ partyType, parties, value, onChange, onPartyCreated, placeholder }: Props) {
  const selectedParty = parties.find((p) => p.id === value);
  const [query, setQuery] = useState(selectedParty?.name ?? "");
  const [open, setOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<PartyForm>(emptyPartyForm);
  const inputRef = useRef<HTMLInputElement>(null);
  const rect = useFloatingPosition(inputRef, open);

  useEffect(() => {
    const p = value ? parties.find((party) => party.id === value) : undefined;
    setQuery(p?.name ?? "");
  }, [value, parties]);

  useEffect(() => {
    if (!open) return;
    function close(e: MouseEvent) {
      if (inputRef.current && inputRef.current.parentElement?.parentElement?.contains(e.target as Node)) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const label = partyType === "customer" ? "customer" : "supplier";
  const filtered = query.trim()
    ? parties.filter((party) => party.name.toLowerCase().includes(query.trim().toLowerCase()))
    : parties;
  const exactMatch = parties.some((party) => party.name.toLowerCase() === query.trim().toLowerCase());
  const showCreate = query.trim().length > 0 && !exactMatch;

  function openCreateDialog(name = query.trim()) {
    setForm({ ...emptyPartyForm, name });
    setError(null);
    setOpen(false);
    setDialogOpen(true);
  }

  function select(party: Party) {
    onChange(party.id);
    setQuery(party.name);
    setOpen(false);
  }

  async function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (parties.some((party) => party.name.trim().toLowerCase() === form.name.trim().toLowerCase())) {
      setError(`A ${label} with this name already exists. Select it from the search results.`);
      return;
    }
    setCreating(true);
    try {
      const party = await api.createParty({
        name: form.name.trim(),
        partyType,
        phone: form.phone ? withPrefix(form.phone) : undefined,
        email: form.email.trim() || undefined,
        gstin: form.gstin.trim() || undefined,
        pan: form.pan.trim() || undefined,
        ...(partyType === "customer"
          ? { shippingAddress: form.address.trim() || undefined }
          : {
              address: form.address.trim() || undefined,
              bankName: form.bankName.trim() || undefined,
              bankAccount: form.bankAccount.trim() || undefined,
              bankIfsc: form.bankIfsc.trim() || undefined,
            }),
      });
      onPartyCreated(party);
      onChange(party.id);
      setQuery(party.name);
      setDialogOpen(false);
      setForm(emptyPartyForm);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : `Failed to create ${label}.`);
    } finally {
      setCreating(false);
    }
  }

  const setField = (field: keyof PartyForm, nextValue: string) =>
    setForm((current) => ({ ...current, [field]: nextValue }));

  return (
    <>
      <div className="relative">
        <div className="flex gap-2">
          <input
            ref={inputRef}
            type="text"
            value={query}
            placeholder={placeholder ?? `Search ${label}s…`}
            autoComplete="off"
            aria-label={`Search ${label}s`}
            className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            onChange={(e) => {
              setQuery(e.target.value);
              onChange("");
              setOpen(true);
              setError(null);
            }}
            onFocus={() => setOpen(true)}
          />
          <button
            type="button"
            aria-label={`Add ${label}`}
            title={`Add ${label}`}
            disabled={query.trim().length > 0 && exactMatch}
            onClick={() => openCreateDialog()}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-emerald-600 bg-emerald-600 text-xl font-medium leading-none text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5" aria-hidden="true">
              <path strokeLinecap="round" d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </div>

        {open && (filtered.length > 0 || showCreate) && rect && (
          <ul
            style={{
              position: "fixed",
              top: rect.placement === "bottom" ? rect.top : undefined,
              bottom: rect.placement === "top" ? rect.bottom : undefined,
              left: rect.left,
              width: rect.width,
              maxHeight: rect.maxHeight,
              zIndex: 9999,
            }}
            className="overflow-auto rounded-xl border border-slate-200 bg-white py-1 text-sm shadow-lg"
          >
            {filtered.map((party) => (
              <li key={party.id}
                onMouseDown={(e) => { e.preventDefault(); select(party); }}
                className="flex cursor-pointer items-center gap-2 px-3 py-2 hover:bg-emerald-50">
                <span className="font-medium text-slate-900">{party.name}</span>
                {party.phone && <span className="text-xs text-slate-400">{party.phone}</span>}
              </li>
            ))}
            {showCreate && (
              <li onMouseDown={(e) => { e.preventDefault(); openCreateDialog(query.trim()); }}
                className="flex cursor-pointer items-center gap-2 border-t border-slate-100 px-3 py-2 font-medium text-emerald-700 hover:bg-emerald-50">
                + Add {label} details for “{query.trim()}”
              </li>
            )}
          </ul>
        )}
      </div>

      {error && !dialogOpen && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}

      {dialogOpen && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/50 p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget && !creating) setDialogOpen(false); }}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="quick-add-party-title"
            className="my-auto w-full max-w-xl rounded-xl bg-white p-5 shadow-2xl sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="quick-add-party-title" className="text-lg font-semibold text-slate-900">Add {label}</h2>
                <p className="mt-1 text-sm text-slate-500">Enter the details to add this {label} to your invoice.</p>
              </div>
              <button type="button" aria-label="Close dialog" disabled={creating}
                onClick={() => setDialogOpen(false)}
                className="rounded-md p-1 text-xl leading-none text-slate-500 hover:bg-slate-100 disabled:opacity-50">×</button>
            </div>
            <form onSubmit={handleCreate} className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700 sm:col-span-2">
                Name *
                <input required autoFocus value={form.name} onChange={(e) => setField("name", e.target.value)}
                  className={inputClass} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                Contact number
                <PhoneInput value={form.phone} onChange={(value) => setField("phone", value)} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                Email
                <input type="email" value={form.email} onChange={(e) => setField("email", e.target.value)}
                  placeholder="name@example.com" className={inputClass} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                GSTIN / UIN
                <input value={form.gstin} onChange={(e) => setField("gstin", e.target.value)} className={inputClass} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                PAN
                <input value={form.pan} onChange={(e) => setField("pan", e.target.value)} className={inputClass} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700 sm:col-span-2">
                {partyType === "customer" ? "Shipping address" : "Address"}
                <input value={form.address} onChange={(e) => setField("address", e.target.value)}
                  className={inputClass} />
              </label>
              {partyType !== "customer" && (
                <>
                  <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                    Bank name
                    <input value={form.bankName} onChange={(e) => setField("bankName", e.target.value)}
                      className={inputClass} />
                  </label>
                  <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
                    Account number
                    <input value={form.bankAccount} onChange={(e) => setField("bankAccount", e.target.value)}
                      className={inputClass} />
                  </label>
                  <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700 sm:col-span-2">
                    IFSC code
                    <input value={form.bankIfsc} onChange={(e) => setField("bankIfsc", e.target.value)}
                      className={inputClass} />
                  </label>
                </>
              )}
              {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
              <div className="flex justify-end gap-2 sm:col-span-2">
                <button type="button" disabled={creating} onClick={() => setDialogOpen(false)}
                  className="min-h-10 cursor-pointer rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                  Cancel
                </button>
                <button type="submit" disabled={creating}
                  className="min-h-10 cursor-pointer rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
                  {creating ? "Adding…" : `Add ${label}`}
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
