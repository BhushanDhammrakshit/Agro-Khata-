import { redirect } from "next/navigation";
import Link from "next/link";
import { serverApi } from "@/lib/server-api";
import { AppShell } from "@/components/AppShell";
import { formatCompactINR, formatINR } from "@/lib/currency";

export default async function DashboardPage() {
  const tenant = await serverApi.getMyTenant().catch((err) => { if (err?.status === 401) redirect("/login"); return null; });
  const isRental = tenant?.businessType === "vehicle_rental";
  const trialDaysRemaining = tenant?.subscriptionStatus === "trial" && tenant.trialEndsAt
    ? Math.max(0, Math.ceil((new Date(tenant.trialEndsAt).getTime() - Date.now()) / 86_400_000))
    : null;
  const [kpis, rentalKpis] = await Promise.all([
    isRental ? Promise.resolve(null) : serverApi.getDashboardKpis().catch(() => null),
    isRental ? serverApi.getRentalDashboardKpis().catch(() => null) : Promise.resolve(null),
  ]);
  const rentalProfitThisMonth = rentalKpis
    ? Number(rentalKpis.revenueThisMonth) - Number(rentalKpis.operatingCostsThisMonth)
    : undefined;

  const kpiCards = isRental
    ? [
        { label: "Rental Revenue This Month", value: rentalKpis?.revenueThisMonth, format: "currency" as const, color: "text-[var(--color-teal)]", href: "/reports/rental" },
        { label: "Trips This Month", value: rentalKpis?.tripsThisMonth, format: "count" as const, color: "text-[var(--color-ink)]", href: "/trips" },
        { label: "Active Trips", value: rentalKpis?.activeTrips, format: "count" as const, color: "text-[var(--color-info)]", href: "/trips" },
        { label: "Renter Balance Due", value: rentalKpis?.renterOutstanding, format: "currency" as const, color: "text-[var(--color-accent-dark)]", href: "/reports/rental" },
        { label: "Operating Costs This Month", value: rentalKpis?.operatingCostsThisMonth, format: "currency" as const, color: "text-[var(--color-overdue)]", href: "/rental/expenses" },
        { label: "Profit This Month", value: rentalProfitThisMonth, format: "currency" as const, color: "text-[var(--color-teal)]", href: "/reports/rental" },
      ]
    : [
        { label: "Sales This Month", value: kpis?.salesThisMonth, format: "currency" as const, color: "text-[var(--color-teal)]", href: "/sales-invoices" },
        { label: "Purchases This Month", value: kpis?.purchasesThisMonth, format: "currency" as const, color: "text-[var(--color-ink)]", href: "/purchase-invoices" },
        { label: "Total Receivable", value: kpis?.totalReceivable, format: "currency" as const, color: "text-[var(--color-info)]", href: "/reports/outstanding?type=receivable" },
        { label: "Total Payable", value: kpis?.totalPayable, format: "currency" as const, color: "text-[var(--color-accent-dark)]", href: "/reports/outstanding?type=payable" },
        { label: "Expenses This Month", value: kpis?.expensesThisMonth, format: "currency" as const, color: "text-[var(--color-overdue)]", href: "/expenses" },
      ];
  const quickActions = isRental
    ? [
        { href: "/trips", label: "+ Add a Trip", primary: true },
        { href: "/rental/expenses", label: "+ Record Expense", primary: false },
        { href: "/renters", label: "+ Add Renter", primary: false },
      ]
    : [
        { href: "/sales-invoices/new", label: "+ New Sale Invoice", primary: true },
        { href: "/purchase-invoices/new", label: "+ New Purchase Invoice", primary: false },
        { href: "/expenses", label: "+ Record Expense", primary: false },
        { href: "/transactions", label: "+ Log Transaction", primary: false },
      ];

  return (
    <AppShell title="Dashboard" tenantName={tenant?.name}>

      {trialDaysRemaining !== null && (
        <div className={`mb-6 flex flex-wrap items-center justify-between gap-3 border p-4 text-sm ${trialDaysRemaining === 0 ? "border-red-300 bg-red-50 text-red-900" : "border-amber-300 bg-amber-50 text-amber-950"}`}>
          <p>
            {trialDaysRemaining === 0
              ? "Your free trial has ended. Your data is read-only until your plan is activated."
              : `Your ${tenant?.subscriptionPlan ?? "Growth"} plan trial has ${trialDaysRemaining} day${trialDaysRemaining === 1 ? "" : "s"} remaining.`}
          </p>
          <Link href="/settings/billing" className="font-bold underline underline-offset-2">Plan & billing</Link>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {kpiCards.map((c) => (
          <Link key={c.label} href={c.href} className="block min-w-0 border-y border-[var(--color-border)] bg-[var(--color-paper-light)] px-4 py-4 hover:bg-[var(--color-paper)] transition-colors">
            <p className="text-xs font-bold text-[var(--color-muted)]">{c.label}</p>
            <p className={`mt-1 break-words text-xl font-extrabold tabular-nums sm:text-2xl ${c.color}`} title={c.value !== undefined ? (c.format === "currency" ? formatINR(c.value) : String(c.value)) : undefined}>
              {c.value !== undefined ? (c.format === "currency" ? formatCompactINR(c.value) : String(c.value)) : "—"}
            </p>
          </Link>
        ))}
        {!isRental && <Link href="/reports/stock-summary" className="block min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:bg-slate-50 transition-colors">
          <p className="text-xs text-slate-500">Low Stock Items</p>
          <p className={`mt-1 break-words text-xl font-semibold sm:text-2xl ${kpis?.lowStockCount ? "text-red-600" : "text-slate-800"}`}>
            {kpis ? String(kpis.lowStockCount) : "—"}
          </p>
        </Link>}
      </div>
      {isRental && !rentalKpis && <p role="alert" className="mt-4 text-sm text-red-600">Rental dashboard metrics could not be loaded.</p>}

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {quickActions.map((action) => (
          <Link key={action.href} href={action.href}
            className={action.primary
              ? "flex items-center justify-center border border-[var(--color-ink)] bg-[var(--color-ink)] p-5 text-sm font-bold text-[var(--color-paper-light)] hover:bg-[var(--color-ink-soft)] dark:border-[var(--color-accent-dark-theme)] dark:bg-[var(--color-accent-dark-theme)] dark:text-[#1E1F2B] dark:hover:bg-[var(--color-accent-strong-dark)]"
              : "flex items-center justify-center border border-[var(--color-border)] bg-[var(--color-paper-light)] p-5 text-sm font-bold text-[var(--color-ink)] hover:bg-[var(--color-paper)]"}>
            {action.label}
          </Link>
        ))}
      </div>

      {!isRental && <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Link href="/reports/outstanding?type=receivable" className="flex items-center justify-between gap-3 border border-[#C6D5DF] bg-[#E7EDF1] p-4 hover:bg-[#D9E4EA] dark:border-[#536778] dark:bg-[#2E3B47] dark:hover:bg-[#374C5C]">
          <div className="min-w-0">
            <p className="text-sm font-medium text-blue-800 dark:text-blue-300">Outstanding Receivables</p>
            <p className="text-xs text-blue-600 dark:text-blue-400">Customers who owe you</p>
          </div>
          <span className="shrink-0 break-words text-right text-lg font-semibold text-blue-700 dark:text-blue-300" title={kpis ? formatINR(kpis.totalReceivable) : undefined}>
            {kpis ? formatCompactINR(kpis.totalReceivable) : "—"}
          </span>
        </Link>
        <Link href="/reports/outstanding?type=payable" className="flex items-center justify-between gap-3 border border-[#DFC29F] bg-[#F2DFC9] p-4 hover:bg-[#E8CBAA] dark:border-[#735E48] dark:bg-[#49372A] dark:hover:bg-[#59422F]">
          <div className="min-w-0">
            <p className="text-sm font-medium text-orange-800 dark:text-orange-300">Outstanding Payables</p>
            <p className="text-xs text-orange-600 dark:text-orange-400">Suppliers you owe</p>
          </div>
          <span className="shrink-0 break-words text-right text-lg font-semibold text-orange-700 dark:text-orange-300" title={kpis ? formatINR(kpis.totalPayable) : undefined}>
            {kpis ? formatCompactINR(kpis.totalPayable) : "—"}
          </span>
        </Link>
      </div>}
    </AppShell>
  );
}

