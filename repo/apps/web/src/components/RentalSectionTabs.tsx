"use client";

import Link from "next/link";

type Section = "fleet" | "people" | "money";
type View =
  | "vehicles"
  | "maintenance"
  | "drivers"
  | "renters"
  | "expenses"
  | "payouts";

const sections: Record<Section, { view: View; label: string; href: string }[]> = {
  fleet: [
    { view: "vehicles", label: "Vehicles", href: "/vehicles" },
    { view: "maintenance", label: "Maintenance", href: "/maintenance" },
  ],
  people: [
    { view: "renters", label: "Renters", href: "/renters" },
    { view: "drivers", label: "Drivers", href: "/drivers" },
  ],
  money: [
    { view: "expenses", label: "Expenses", href: "/rental/expenses" },
    { view: "payouts", label: "Driver Payouts", href: "/driver-payouts" },
  ],
};

export function RentalSectionTabs({
  section,
  active,
}: {
  section: Section;
  active: View;
}) {
  return (
    <nav     aria-label={`${section[0].toUpperCase()}${section.slice(1)} views`} className="mb-5 flex gap-2 border-b border-slate-200">
      {sections[section].map((tab) => (
        <Link
          key={tab.view}
          href={tab.href}
          aria-current={active === tab.view ? "page" : undefined}
          className={`border-b-2 px-3 py-2 text-sm font-medium ${
            active === tab.view
              ? "border-emerald-600 text-emerald-700"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
