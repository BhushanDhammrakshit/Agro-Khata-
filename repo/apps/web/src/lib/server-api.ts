import { cookies } from "next/headers";
import type {
  AuthUser, TenantSummary, DashboardKpis, RentalDashboardKpis, Invoice, Party, PartyType,
  Item, Expense, Driver, Vehicle, SubscriptionSummary,
} from "./api";

const API_URL = (
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:3001/api"
).replace(/\/$/, "");

async function serverGet<T>(path: string): Promise<T> {
  const cookieStore = await cookies();
  const token = cookieStore.get("access_token")?.value;

  const res = await fetch(`${API_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Cookie: `access_token=${token}` } : {}),
    },
    cache: "no-store",
  });

  const body = await res.json().catch(() => undefined);
  if (!res.ok) {
    throw Object.assign(new Error(body?.message ?? "Request failed"), { status: res.status });
  }
  return body as T;
}

export const serverApi = {
  getMe:             () => serverGet<AuthUser>("/auth/me"),
  getMyTenant:       () => serverGet<TenantSummary>("/tenants/me"),
  getMySubscription: () => serverGet<SubscriptionSummary>("/subscriptions/me"),
  getDashboardKpis:  () => serverGet<DashboardKpis>("/reports/dashboard"),
  getRentalDashboardKpis: () => serverGet<RentalDashboardKpis>("/reports/rental-dashboard"),
  listSalesInvoices: () => serverGet<Invoice[]>("/sales-invoices"),
  listPurchaseInvoices: () => serverGet<Invoice[]>("/purchase-invoices"),
  getSalesInvoice:   (id: string) => serverGet<Invoice>(`/sales-invoices/${id}`),
  getPurchaseInvoice: (id: string) => serverGet<Invoice>(`/purchase-invoices/${id}`),
  getParty:          (id: string) => serverGet<Party>(`/parties/${id}`),
  listParties:       (partyType?: PartyType) => serverGet<Party[]>(`/parties${partyType ? `?partyType=${partyType}` : ""}`),
  listItems:         () => serverGet<Item[]>("/items"),
  listExpenses:      () => serverGet<Expense[]>("/expenses"),
  listDrivers:       () => serverGet<Driver[]>("/drivers"),
  listVehicles:      () => serverGet<Vehicle[]>("/vehicles"),
  listTransactions: (page = 1) => serverGet<unknown>(`/transactions?page=${page}`),
};
