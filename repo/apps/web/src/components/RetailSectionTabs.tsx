"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type RetailSection = "parties" | "invoices";

const TABS: Record<RetailSection, { href: string; label: string }[]> = {
  parties: [
    { href: "/customers", label: "Customers" },
    { href: "/suppliers", label: "Suppliers" },
    { href: "/drivers", label: "Drivers" },
  ],
  invoices: [
    { href: "/sales-invoices", label: "Sales Invoices" },
    { href: "/purchase-invoices", label: "Purchase Invoices" },
  ],
};

export function RetailSectionTabs({
  section,
  onNavigate,
}: {
  section: RetailSection;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav aria-label={`${section === "parties" ? "Parties" : "Invoices"} tabs`} className="mb-5 flex gap-2 border-b border-slate-200">
      {TABS[section].map((tab) => {
        const active = pathname?.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            onClick={() => {
              if (!pathname?.startsWith(tab.href)) onNavigate?.();
            }}
            aria-current={active ? "page" : undefined}
            className={`border-b-2 px-3 py-2 text-sm font-medium ${
              active
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
