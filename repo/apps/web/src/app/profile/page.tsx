"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { api, AuthUser } from "@/lib/api";
import { useAppUser } from "@/lib/AppUserContext";

export default function ProfilePage() {
  const { companies, setMe } = useAppUser();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getMe().then((u) => {
      setUser(u);
      setName(u.name);
      setEmail(u.email);
    }).catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed to load profile."));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const updated = await api.updateMe({ name, email: email || undefined });
      setUser(updated);
      setMe(updated);
      setSaved(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePasswordSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setPasswordSaved(false);
    try {
      await api.setPassword(password);
      setPassword("");
      setPasswordSaved(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update password.");
    } finally {
      setSaving(false);
    }
  }

  const initials = user?.name
    ? user.name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2)
    : "?";

  return (
    <AppShell title="My Profile">
      <div className="mx-auto max-w-6xl space-y-6">
        <section className="relative overflow-hidden rounded-2xl bg-slate-900 p-6 text-white shadow-sm sm:p-8">
          <div aria-hidden="true" className="absolute -right-12 -top-20 h-56 w-56 rounded-full bg-emerald-500/20 blur-3xl" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-emerald-400/20 text-2xl font-bold text-emerald-200 ring-1 ring-white/15">
                {initials}
              </div>
              <div>
                <p className="text-sm font-medium text-emerald-200">Account overview</p>
                <h2 className="mt-1 text-2xl font-semibold">{user?.name ? `Welcome, ${user.name}` : "Welcome"}</h2>
                <p className="mt-1 text-sm text-slate-300">{user?.email ?? "Loading your account…"}</p>
              </div>
            </div>
            <Link href="/dashboard" className="inline-flex w-fit items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-emerald-50">
              Go to dashboard
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </section>

        <section aria-label="Account summary" className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Account role</p>
            <p className="mt-2 text-lg font-semibold capitalize text-slate-900">{user?.role ?? "—"}</p>
            <p className="mt-1 text-xs text-slate-500">Your access level in this company</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Company access</p>
            <p className="mt-2 text-lg font-semibold text-slate-900">{companies.length}</p>
            <p className="mt-1 text-xs text-slate-500">{companies.length === 1 ? "Company connected to your account" : "Companies connected to your account"}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Sign-in security</p>
            <p className="mt-2 text-lg font-semibold text-slate-900">{user?.hasPassword ? "Password enabled" : "OTP sign-in"}</p>
            <p className="mt-1 text-xs text-slate-500">{user?.hasPassword ? "A password is set for your account" : "Set a password for faster sign-in"}</p>
          </div>
        </section>

        <section>
          <div className="mb-3">
            <h2 className="text-lg font-semibold text-slate-900">Manage your account</h2>
            <p className="mt-1 text-sm text-slate-500">Jump to the settings you use most.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <a href="#profile-details" className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-5 w-5"><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.5-3.5 3-5.5 7-5.5s6.5 2 7 5.5" /></svg>
              </span>
              <h3 className="mt-4 font-semibold text-slate-900 group-hover:text-emerald-700">Personal details</h3>
              <p className="mt-1 text-sm text-slate-500">Update your name and email address.</p>
            </a>
            <a href="#security" className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-700" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-5 w-5"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 118 0v3M12 14v3" /></svg>
              </span>
              <h3 className="mt-4 font-semibold text-slate-900 group-hover:text-emerald-700">Password &amp; security</h3>
              <p className="mt-1 text-sm text-slate-500">Set or update your sign-in password.</p>
            </a>
            <Link href="/settings/company" className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 text-sky-700" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-5 w-5"><path d="M3 21h18M5 21V6l7-3v18m0-12h7v12M8 8h1m-1 4h1m-1 4h1m7-1h1m-1 3h1" /></svg>
              </span>
              <h3 className="mt-4 font-semibold text-slate-900 group-hover:text-emerald-700">Company settings</h3>
              <p className="mt-1 text-sm text-slate-500">Manage your business information.</p>
            </Link>
            <Link href="/dashboard" className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-50 text-violet-700" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-5 w-5"><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="3" width="8" height="5" rx="1.5" /><rect x="13" y="10" width="8" height="11" rx="1.5" /><rect x="3" y="13" width="8" height="8" rx="1.5" /></svg>
              </span>
              <h3 className="mt-4 font-semibold text-slate-900 group-hover:text-emerald-700">Business dashboard</h3>
              <p className="mt-1 text-sm text-slate-500">Return to your daily business overview.</p>
            </Link>
          </div>
        </section>

        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <form id="profile-details" onSubmit={handleSave} className="scroll-mt-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-slate-900">Personal details</h2>
              <p className="mt-1 text-sm text-slate-500">Keep your account information up to date.</p>
            </div>

            <div className="mb-4">
              <label htmlFor="profile-name" className="mb-1.5 block text-sm font-medium text-slate-700">Full name</label>
              <input id="profile-name" value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }}
                required className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" />
            </div>

            <div className="mb-5">
              <label htmlFor="profile-email" className="mb-1.5 block text-sm font-medium text-slate-700">Email address</label>
              <input id="profile-email" type="email" required value={email}
                onChange={(e) => { setEmail(e.target.value); setSaved(false); }} placeholder="you@example.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" />
            </div>

            {saved && <p role="status" className="mb-4 text-sm text-emerald-600">Profile updated successfully.</p>}

            <button type="submit" disabled={saving}
              className="w-full cursor-pointer rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? "Saving…" : "Save changes"}
            </button>
          </form>

          <form id="security" onSubmit={handlePasswordSave} className="scroll-mt-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-slate-900">Password &amp; security</h2>
              <p className="mt-1 text-sm text-slate-500">
                {user?.hasPassword ? "Update your password to keep your account secure." : "Set a password to sign in without requesting an OTP."}
              </p>
            </div>
            <label htmlFor="profile-password" className="mb-1.5 block text-sm font-medium text-slate-700">New password</label>
            <input id="profile-password" required minLength={8} type="password" autoComplete="new-password"
              value={password} onChange={(e) => { setPassword(e.target.value); setPasswordSaved(false); }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" />
            <p className="mt-2 text-xs text-slate-500">Use at least 8 characters.</p>
            {passwordSaved && <p role="status" className="mt-3 text-sm text-emerald-600">Password updated successfully.</p>}
            <button type="submit" disabled={saving}
              className="mt-5 w-full cursor-pointer rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? "Saving…" : "Update password"}
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
