import { redirect } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { serverApi } from "@/lib/server-api";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

const monthlyPrices = { starter: 699, growth: 1499, pro: 2999 };

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "—";
}

export default async function BillingSettingsPage() {
  const [tenant, subscription] = await Promise.all([
    serverApi.getMyTenant().catch((err) => { if (err?.status === 401) redirect("/login"); throw err; }),
    serverApi.getMySubscription().catch((err) => { if (err?.status === 401) redirect("/login"); throw err; }),
  ]);
  const trialEnded = subscription.status === "trial" && subscription.trialEndsAt
    ? new Date(subscription.trialEndsAt).getTime() <= Date.now()
    : subscription.status === "active" && subscription.currentPeriodEnd
      ? new Date(subscription.currentPeriodEnd).getTime() <= Date.now()
      : ["past_due", "cancelled", "suspended"].includes(subscription.status);

  return (
    <AppShell title="Plan & Billing" tenantName={tenant.name}>
      <section className="max-w-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm text-slate-500">Current plan</p>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-2xl font-bold text-slate-900">{subscription.planName}</h2>
          <span className={`rounded-full px-3 py-1 text-sm font-semibold capitalize ${trialEnded ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-800"}`}>
            {trialEnded ? "Read-only" : subscription.status.replace("_", " ")}
          </span>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          {subscription.status === "trial"
            ? `Free trial ends ${formatDate(subscription.trialEndsAt)}.`
            : subscription.currentPeriodEnd
              ? `Current period ends ${formatDate(subscription.currentPeriodEnd)}.`
              : "No renewal date is set."}
        </p>
        <p className="mt-1 text-sm text-slate-600">
          Standard price: {money.format(monthlyPrices[subscription.planCode])} per month.
        </p>

        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
          <div><dt className="text-xs text-slate-500">Users</dt><dd className="mt-1 font-semibold">{subscription.usage.users} / {subscription.limits.users}</dd></div>
          <div><dt className="text-xs text-slate-500">Invoices this month</dt><dd className="mt-1 font-semibold">{subscription.usage.invoicesThisMonth} / {subscription.limits.monthlyInvoices ?? "Unlimited"}</dd></div>
          <div><dt className="text-xs text-slate-500">Active vehicles</dt><dd className="mt-1 font-semibold">{subscription.usage.vehicles} / {subscription.limits.vehicles ?? "Unlimited"}</dd></div>
        </dl>

        {trialEnded && (
          <p role="alert" className="mt-6 border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            Your subscription is inactive. Your records remain available to view and export, but changes are paused until the plan is activated.
          </p>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/pricing" className="inline-flex min-h-11 items-center bg-[#17233f] px-4 text-sm font-semibold text-white hover:bg-[#2c6661]">
            View plans
          </Link>
          <Link href="/contact?type=contact" className="inline-flex min-h-11 items-center border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Contact us to activate
          </Link>
        </div>
        <p className="mt-4 text-xs text-slate-500">Payments and automatic renewals are not yet available in the app.</p>
      </section>
    </AppShell>
  );
}
