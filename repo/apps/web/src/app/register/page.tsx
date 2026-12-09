"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/styles";
import { ForceLightTheme } from "@/components/ForceLightTheme";
import { useAppUser } from "@/lib/AppUserContext";

const initialForm = {
  businessType: "retail" as "retail" | "vehicle_rental",
  subscriptionPlan: "growth" as "starter" | "growth" | "pro",
  companyName: "",
  legalName: "",
  address: "",
  contactEmail: "",
  pan: "",
  ownerName: "",
  ownerEmail: "",
  password: "",
  confirmPassword: "",
  rentalInvoicePrefix: "TRIP-",
  defaultPricingUnit: "per_day" as "per_day" | "per_km" | "per_hour" | "fixed_package",
  gstEnabled: false,
  gstRate: "0",
  reminderLeadDays: "30",
};

export default function RegisterPage() {
  const router = useRouter();
  const { dict } = useLanguage();
  const { me } = useAppUser();
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Only prefilled when arriving here already signed in (e.g. via "Register
  // another company" from the sidebar) — the standalone landing-page flow has
  // no `me` yet, so those fields stay blank. Still fully editable either way.
  useEffect(() => {
    const requestedPlan = new URLSearchParams(window.location.search).get("plan");
    if (requestedPlan === "starter" || requestedPlan === "growth" || requestedPlan === "pro") {
      setForm((current) => ({ ...current, subscriptionPlan: requestedPlan }));
    }
  }, []);

  useEffect(() => {
    if (!me) return;
    setForm((f) => ({
      ...f,
      ownerName: f.ownerName || me.name || "",
      ownerEmail: f.ownerEmail || me.email || "",
    }));
  }, [me]);

  function update<K extends keyof typeof initialForm>(key: K, value: typeof initialForm[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await api.registerTenant({
        businessType: form.businessType,
        subscriptionPlan: form.subscriptionPlan,
        companyName: form.companyName,
        legalName: form.legalName,
        address: form.address || undefined,
        contactEmail: form.contactEmail || undefined,
        pan: form.pan || undefined,
        ownerName: form.ownerName,
        ownerEmail: form.ownerEmail,
        password: form.password,
        rentalInvoicePrefix: form.businessType === "vehicle_rental" ? form.rentalInvoicePrefix : undefined,
        defaultPricingUnit: form.businessType === "vehicle_rental" ? form.defaultPricingUnit : undefined,
        gstEnabled: form.businessType === "vehicle_rental" ? form.gstEnabled : undefined,
        gstRate: form.businessType === "vehicle_rental" ? Number(form.gstRate) : undefined,
        reminderLeadDays: form.businessType === "vehicle_rental" ? Number(form.reminderLeadDays) : undefined,
      });
      router.push("/login");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to register company.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <ForceLightTheme />
      <header className="w-full p-4">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Back to home
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-6 p-6 pt-0 md:max-w-3xl">
        <div className="text-center">
          <Link href="/" className="inline-block">
            <div className="relative mx-auto mb-3 h-20 w-20 overflow-hidden rounded-2xl bg-white shadow-md">
              <Image src="/VajaBaki.png" alt="VajaBaki" fill className="object-contain p-1" />
            </div>
          </Link>
          <h1 className="text-xl font-semibold text-slate-900">{dict.register.heading}</h1>
        </div>

        <Card>
          <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 text-sm font-semibold text-slate-700">Business Type</legend>
              <select
                value={form.businessType}
                onChange={(e) => update("businessType", e.target.value as typeof initialForm.businessType)}
                className={inputClass}
              >
                <option value="retail">Retail / Agro Mall</option>
                <option value="vehicle_rental">Vehicle Rental</option>
              </select>
            </fieldset>
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 text-sm font-semibold text-slate-700">Choose your 30-day free trial plan</legend>
              <select
                value={form.subscriptionPlan}
                onChange={(e) => update("subscriptionPlan", e.target.value as typeof initialForm.subscriptionPlan)}
                className={inputClass}
              >
                <option value="starter">Starter — ₹699/month</option>
                <option value="growth">Growth — ₹1,499/month</option>
                <option value="pro">Pro — ₹2,999/month</option>
              </select>
              <p className="text-xs text-slate-500">No payment details required. You can contact us to continue after your trial.</p>
            </fieldset>
            <div className="grid gap-5 md:grid-cols-2 md:gap-8">
              <fieldset className="flex flex-col gap-3">
                <legend className="mb-1 text-sm font-semibold text-slate-700">{dict.register.companySection}</legend>
                <input required placeholder={dict.register.companyName} value={form.companyName}
                  onChange={(e) => update("companyName", e.target.value)} className={inputClass} />
                <input required placeholder={dict.register.legalName} value={form.legalName}
                  onChange={(e) => update("legalName", e.target.value)} className={inputClass} />
                <input placeholder={dict.register.address} value={form.address}
                  onChange={(e) => update("address", e.target.value)} className={inputClass} />
                <input placeholder={dict.register.contactEmail} type="email" value={form.contactEmail}
                  onChange={(e) => update("contactEmail", e.target.value)} className={inputClass} />
                <input placeholder={dict.register.pan} value={form.pan}
                  onChange={(e) => update("pan", e.target.value)} className={inputClass} />
                {form.businessType === "vehicle_rental" && (
                  <>
                    <input
                      placeholder="Trip invoice prefix"
                      value={form.rentalInvoicePrefix}
                      onChange={(e) => update("rentalInvoicePrefix", e.target.value)}
                      className={inputClass}
                    />
                    <select
                      value={form.defaultPricingUnit}
                      onChange={(e) => update("defaultPricingUnit", e.target.value as typeof initialForm.defaultPricingUnit)}
                      className={inputClass}
                    >
                      <option value="per_day">Default pricing: per day</option>
                      <option value="per_km">Default pricing: per km</option>
                      <option value="per_hour">Default pricing: per hour</option>
                      <option value="fixed_package">Default pricing: fixed package</option>
                    </select>
                    <label className="flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={form.gstEnabled}
                        onChange={(e) => update("gstEnabled", e.target.checked)}
                      />
                      Enable GST
                    </label>
                    {form.gstEnabled && (
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        placeholder="GST rate (%)"
                        value={form.gstRate}
                        onChange={(e) => update("gstRate", e.target.value)}
                        className={inputClass}
                      />
                    )}
                    <input
                      type="number"
                      min="0"
                      placeholder="Service due reminder lead days"
                      value={form.reminderLeadDays}
                      onChange={(e) => update("reminderLeadDays", e.target.value)}
                      className={inputClass}
                    />
                  </>
                )}
              </fieldset>

              <fieldset className="flex flex-col gap-3 border-t border-slate-100 pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-8">
                <legend className="mb-1 text-sm font-semibold text-slate-700">{dict.register.ownerSection}</legend>
                <input required placeholder={dict.register.ownerName} value={form.ownerName}
                  onChange={(e) => update("ownerName", e.target.value)} className={inputClass} />
                <input required placeholder="Email address" type="email" value={form.ownerEmail}
                  onChange={(e) => update("ownerEmail", e.target.value)} className={inputClass} />
                <input required minLength={8} placeholder="Password (minimum 8 characters)" type="password"
                  autoComplete="new-password" value={form.password}
                  onChange={(e) => update("password", e.target.value)} className={inputClass} />
                <input required minLength={8} placeholder="Confirm password" type="password"
                  autoComplete="new-password" value={form.confirmPassword}
                  onChange={(e) => update("confirmPassword", e.target.value)} className={inputClass} />
              </fieldset>
            </div>

            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button type="submit" disabled={loading}>
              {loading ? dict.register.submitting : dict.register.submit}
            </Button>
          </form>
        </Card>

        <p className="text-center text-sm text-slate-600">
          {dict.register.alreadyRegistered} <Link className="font-medium text-emerald-700 hover:underline" href="/login">{dict.register.login}</Link>
        </p>
      </main>
    </div>
  );
}
