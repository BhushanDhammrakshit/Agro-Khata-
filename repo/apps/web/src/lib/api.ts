// Keep browser requests on the web origin. Next rewrites /api to the backend,
// allowing its httpOnly authentication cookie to belong to the web hostname.
const API_URL = "/api";

// Pre-auth pages that never require a session — a 401 here (e.g. AppUserProvider's
// background getMe() call) must NOT bounce the visitor to /login.
const PUBLIC_PATHS = ["/", "/login", "/register", "/contact", "/superadmin/login"];

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include", // send/receive the httpOnly access_token cookie
    headers: { "Content-Type": "application/json", ...options.headers },
  });

  const body = await res.json().catch(() => undefined);
  if (!res.ok) {
    // Only these two legitimately return 401 for a wrong password/OTP during login itself.
    const isLoginAttempt = path === "/auth/password/login" || path === "/auth/otp/verify";
    const onPublicPage = typeof window !== "undefined" && PUBLIC_PATHS.includes(window.location.pathname);
    if (res.status === 401 && typeof window !== "undefined" && !isLoginAttempt && !onPublicPage) {
      // Stale/invalid session (e.g. token's user no longer exists) — force a clean re-login.
      clearCache();
      if (!window.location.pathname.startsWith("/login")) window.location.href = "/login";
    }
    throw new ApiError(body?.message ?? "Something went wrong.", res.status);
  }
  return body as T;
}

// Lightweight in-memory GET cache so reference data (parties, items, drivers,
// vehicles…) is fetched once on load and reused instantly across pages.
interface CacheEntry { value: unknown; expires: number; }
const getCache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();
const REF_TTL     = 60_000;  // stable reference data: parties, items, etc.
const LIST_TTL    = 30_000;  // mutable lists: invoices, expenses, KPIs
const SESSION_TTL = 300_000; // session-scoped data: getMe, getMyTenant

function readCachedResponse<T>(path: string): T | null {
  if (typeof window === "undefined") return null;
  const cached = getCache.get(path);
  if (!cached || cached.expires <= Date.now()) {
    if (cached) getCache.delete(path);
    return null;
  }
  return cached.value as T;
}

export type RentalRecordCollection =
  | "drivers"
  | "vehicles"
  | "renters"
  | "trips"
  | "maintenance"
  | "expenses"
  | "driver-payouts";

const RENTAL_RECORDS_STORAGE_PREFIX = "vajabaki:rental-records:latest:";
const LEGACY_RENTAL_TRIPS_STORAGE_PREFIX = "vajabaki:rental-trips:latest:";

function cachedRequest<T>(path: string, ttl = REF_TTL): Promise<T> {
  const now = Date.now();
  const hit = getCache.get(path);
  if (hit && hit.expires > now) return Promise.resolve(hit.value as T);

  const pending = inflight.get(path);
  if (pending) return pending as Promise<T>;

  const p = request<T>(path)
    .then((value) => {
      getCache.set(path, { value, expires: Date.now() + ttl });
      inflight.delete(path);
      return value;
    })
    .catch((err) => {
      // Evict so the next caller triggers a fresh fetch instead of reusing this rejection.
      inflight.delete(path);
      throw err;
    });
  inflight.set(path, p);
  return p;
}

// Drop cached entries whose path starts with any of the given prefixes.
function invalidate(...prefixes: string[]) {
  for (const key of getCache.keys()) {
    if (prefixes.some((p) => key.startsWith(p))) getCache.delete(key);
  }
  const rentalPaths = [
    "/drivers",
    "/vehicles",
    "/renters",
    "/trips",
    "/maintenance",
    "/rental-expenses",
    "/driver-payouts",
  ];
  if (rentalPaths.some((path) =>
    prefixes.some((prefix) => prefix === path || prefix.startsWith(`${path}/`)),
  )) {
    clearPersistentRentalRecordCache();
  }
}

function clearPersistentRentalRecordCache() {
  if (typeof window === "undefined") return;
  try {
    for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
      const key = window.localStorage.key(index);
      if (
        key?.startsWith(RENTAL_RECORDS_STORAGE_PREFIX) ||
        key?.startsWith(LEGACY_RENTAL_TRIPS_STORAGE_PREFIX)
      ) {
        window.localStorage.removeItem(key);
      }
    }
  } catch (error) {
    console.warn("Unable to clear cached rental trips.", error);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isRentalRecordArray(value: unknown): value is Record<string, unknown>[] {
  return Array.isArray(value) && value.every((record: unknown) =>
    isRecord(record) &&
    "id" in record &&
    typeof record.id === "string",
  );
}

function readCachedRentalRecords<T>(
  tenantId: string,
  collection: RentalRecordCollection,
): T[] | null {
  if (typeof window === "undefined") return null;
  try {
    const key = `${RENTAL_RECORDS_STORAGE_PREFIX}${tenantId}:${collection}`;
    const stored = window.localStorage.getItem(key);
    const legacyKey = collection === "trips"
      ? `${LEGACY_RENTAL_TRIPS_STORAGE_PREFIX}${tenantId}`
      : null;
    const legacyStored = stored || (legacyKey ? window.localStorage.getItem(legacyKey) : null);
    if (!legacyStored) return null;
    const parsed: unknown = JSON.parse(legacyStored);
    if (!isRentalRecordArray(parsed)) {
      window.localStorage.removeItem(key);
      if (legacyKey) window.localStorage.removeItem(legacyKey);
      return null;
    }
    if (!stored) {
      cacheLatestRentalRecords(tenantId, collection, parsed);
      if (legacyKey) window.localStorage.removeItem(legacyKey);
    }
    return parsed.slice(0, 10) as T[];
  } catch (error) {
    console.warn("Unable to read cached rental records.", error);
    return null;
  }
}

function rentalRecordTimestamp(value: object): number {
  if (!isRecord(value)) return 0;
  for (const field of [
    "created_at",
    "createdAt",
    "updated_at",
    "updatedAt",
    "starts_at",
    "payment_date",
    "expense_date",
    "maintenance_date",
  ]) {
    const fieldValue = value[field];
    if (typeof fieldValue === "string") {
      const timestamp = Date.parse(fieldValue);
      if (Number.isFinite(timestamp)) return timestamp;
    }
  }
  return 0;
}

function cacheLatestRentalRecords(
  tenantId: string,
  collection: RentalRecordCollection,
  records: object[],
) {
  if (typeof window === "undefined") return;
  const latest = [...records]
    .sort((a, b) => rentalRecordTimestamp(b) - rentalRecordTimestamp(a))
    .slice(0, 10);
  try {
    window.localStorage.setItem(
      `${RENTAL_RECORDS_STORAGE_PREFIX}${tenantId}:${collection}`,
      JSON.stringify(latest),
    );
  } catch (error) {
    console.warn(`Unable to cache latest ${collection} records.`, error);
  }
}

async function cachedRentalRecords<T extends object>(
  collection: RentalRecordCollection,
  path: string,
  ttl: number,
): Promise<T[]> {
  const [tenant, records] = await Promise.all([
    cachedRequest<TenantSummary>("/tenants/me", SESSION_TTL),
    cachedRequest<T[]>(path, ttl),
  ]);
  cacheLatestRentalRecords(tenant.id, collection, records);
  return records;
}

// Every cached response is scoped to whichever tenant was active when it was
// fetched — must be wiped in full on logout so switching companies/logging
// back in doesn't serve another tenant's stale parties/items/invoices/etc.
function clearCache() {
  getCache.clear();
  inflight.clear();
  clearPersistentRentalRecordCache();
}

export interface TenantSummary {
  id: string;
  name: string;
  legalName: string;
  address?: string;
  contactPhone?: string;
  contactEmail?: string;
  pan?: string;
  gstin?: string;
  fssaiNo?: string;
  bankName?: string;
  bankAccount?: string;
  bankIfsc?: string;
  bankUpi?: string;
  invoicePrefix?: string;
  termsConditions?: string;
  logoUrl?: string;
  signatureUrl?: string;
  defaultLanguage: string;
  businessType: "retail" | "vehicle_rental";
  rentalInvoicePrefix?: string;
  nextRentalInvoiceSeq?: string;
}

export interface DashboardKpis {
  totalReceivable: string;
  totalPayable: string;
  salesThisMonth: string;
  purchasesThisMonth: string;
  expensesThisMonth: string;
  lowStockCount: number;
}

export interface RentalDashboardKpis {
  revenueThisMonth: string;
  tripsThisMonth: number;
  activeTrips: number;
  renterOutstanding: string;
  operatingCostsThisMonth: string;
  availableVehicles: number;
}

export interface ReportInvoiceRow {
  id: string;
  invoice_no: string;
  invoice_date: string;
  due_date?: string;
  status: string;
  party_name: string;
  total_amount: string;
  paid_amount: string;
  balance_amount: string;
  is_overdue?: boolean;
}

export interface StockSummaryRow {
  id: string;
  name: string;
  uom: string;
  current_stock: string;
  opening_stock: string;
  sale_price?: string;
  default_rate?: string;
  low_stock_alert_qty?: string;
  is_low_stock: boolean;
}

export interface ProfitLoss {
  revenue: number;
  costOfGoods: number;
  grossProfit: number;
  expenses: number;
  netProfit: number;
}

export interface ExpenseReportRow {
  id: string;
  category: string;
  description?: string;
  amount: string;
  expense_date: string;
  payment_mode: string;
  paid_by?: "owner" | "driver" | "renter";
  trip_id?: string;
  trip_no?: string;
  notes?: string;
  vehicle_id?: string;
  vehicle_no?: string;
}

export type TransactionSuggestionField = "payerName" | "payeeName" | "bankName" | "remark";

export interface TransactionReportRow {
  id: string;
  transaction_date: string;
  payer_name: string;
  payee_name: string;
  bank_name?: string;
  payment_mode: string;
  amount: string;
  remark?: string;
}

export interface LedgerTransaction {
  id: string;
  ref_no: string;
  txn_date: string;
  txn_type: string;
  debit: string;
  credit: string;
  running_balance: string;
  status?: string;
}

export interface PartyLedger {
  party: Party;
  transactions: LedgerTransaction[];
  closingBalance: number;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: "owner" | "staff" | "viewer";
  tenantId: string;
  businessType?: "retail" | "vehicle_rental";
  hasPassword?: boolean;
}

export interface CompanyChoice {
  tenantId: string;
  companyName: string;
  businessType: "retail" | "vehicle_rental";
  role: AuthUser["role"];
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: AuthUser["role"];
  isActive: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  performedByName: string | null;
}

export type PartyType = "customer" | "supplier" | "both";

export interface Party {
  id: string;
  name: string;
  partyType: PartyType;
  phone?: string;
  email?: string;
  address?: string;
  shippingAddress?: string;
  gstin?: string;
  pan?: string;
  fssaiNo?: string;
  state?: string;
  openingBalance: string;
  creditLimit?: string;
  bankName?: string;
  bankAccount?: string;
  bankIfsc?: string;
  invoicePrefix?: string;
  nextInvoiceSeq?: string;
  poPrefix?: string;
  nextPoSeq?: string;
  farmerCode?: string;
  isActive: boolean;
  // Only present on list() responses — true if never referenced by an invoice/payment (safe to hard-delete).
  canDelete?: boolean;
}

export interface Driver {
  id: string;
  name: string;
  licenceNo?: string;
  phone?: string;
  isActive: boolean;
  canDelete?: boolean;
}

export interface RentalRenter {
  id: string;
  name: string;
  phone?: string;
  alternate_phone?: string;
  address?: string;
  notes?: string;
  renter_type: "individual" | "company";
  do_not_rent: boolean;
  total_trips: number;
  outstanding_balance: string;
}

export interface RentalTrip {
  id: string;
  trip_no: string;
  renter_id: string;
  renter_name: string;
  vehicle_id: string;
  vehicle_no: string;
  driver_id?: string;
  driver_name?: string;
  pickup_location?: string;
  destination?: string;
  starts_at: string;
  expected_end_at: string;
  actual_end_at?: string;
  created_at?: string;
  status: "booked" | "ongoing" | "completed" | "cancelled";
  final_amount: string;
  total_received: string;
  balance_due: string;
  net_profit: string;
  advance_received?: string;
  security_deposit?: string;
  self_drive?: boolean;
  notes?: string;
  km_driven?: string;
}

export interface RentalTripPayment {
  id: string;
  trip_id: string;
  amount: string;
  payment_date: string;
  payment_mode: "cash" | "upi" | "bank_transfer" | "cheque" | "card" | "other";
  reference_no?: string;
  notes?: string;
  created_at: string;
}

export interface RentalMaintenance {
  id: string;
  vehicle_id: string;
  vehicle_no: string;
  maintenance_type: string;
  maintenance_date: string;
  cost: string;
  status: "in_progress" | "completed";
  description?: string;
  next_service_date?: string;
}

export interface DriverPayout {
  id: string;
  driver_id: string;
  driver_name: string;
  period_from: string;
  period_to: string;
  base_pay: string;
  trip_allowances: string;
  advances_deducted: string;
  net_paid: string;
  payment_date: string;
  payment_mode: string;
  trip_numbers: string[];
  trip_ids: string[];
}

export interface RentalExpense {
  id: string;
  trip_id?: string;
  trip_no?: string;
  vehicle_id?: string;
  vehicle_no?: string;
  driver_id?: string;
  driver_name?: string;
  description?: string;
  expense_date: string;
  category: string;
  amount: string;
  paid_by: "owner" | "driver" | "renter";
  payment_mode: string;
  notes?: string;
}

export interface VehicleDocument {
  id: string;
  vehicle_id: string;
  document_type: string;
  document_number?: string;
  file_name?: string;
  file_url: string;
  created_at: string;
}

export interface Vehicle {
  id: string;
  vehicleNo: string;
  name?: string;
  loadCapacity?: string;
  isActive: boolean;
  canDelete?: boolean;
}

export interface Item {
  id: string;
  name: string;
  uom: string;
  defaultRate?: string;
  hsnCode?: string;
  gstRate: string;
  salePrice?: string;
  openingStock: string;
  currentStock: string;
  lowStockAlertQty?: string;
  isActive: boolean;
  canDelete?: boolean;
}

export type InvoiceStatus = "draft" | "sent" | "partially_paid" | "paid" | "overdue" | "cancelled";
export type PaymentMode = "cash" | "bank_transfer" | "upi" | "cheque" | "adjustment" | "online" | "card" | "other";

export interface InvoiceLineItemInput {
  itemId?: string;
  itemName: string;
  uom: string;
  qty: number;
  rate: number;
  gstRate?: number;
}

export interface InvoiceItem {
  id: string;
  lineNo: number;
  itemId?: string;
  itemName: string;
  uom: string;
  qty: string;
  rate: string;
  gstRate: string;
  taxableValue: string;
  gstAmount: string;
  lineTotal: string;
}

export interface InvoicePayment {
  id: string;
  amount: string;
  paidDate: string;
  paymentMode: PaymentMode;
  referenceNo?: string;
  notes?: string;
  createdAt: string;
}

export interface Invoice {
  id: string;
  partyId: string;
  partyName?: string;
  invoiceNo: string;
  invoiceDate: string;
  dueDate?: string;
  isGstInvoice: boolean;
  placeOfSupply?: string;
  subTotal: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  totalAmount: string;
  paidAmount: string;
  balanceAmount: string;
  status: InvoiceStatus;
  notes?: string;
  driverName?: string;
  driverId?: string;
  vehicleNo?: string;
  poNo?: string;
  poDate?: string;
  asnNo?: string;
  grnNo?: string;
  items?: InvoiceItem[];
  payments?: InvoicePayment[];
}

export interface InvoicePage {
  rows: Invoice[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CreateInvoiceDto {
  partyId: string;
  invoiceNo: string;
  invoiceDate: string;
  dueDate?: string;
  isGstInvoice?: boolean;
  isInterState?: boolean;
  placeOfSupply?: string;
  notes?: string;
  driverName?: string;
  driverId?: string;
  vehicleNo?: string;
  vehicleId?: string;
  poNo?: string;
  poDate?: string;
  asnNo?: string;
  items: InvoiceLineItemInput[];
}

export interface CreateSalesInvoiceDto extends CreateInvoiceDto {
  grnNo?: string;
}

export interface CreatePaymentDto {
  amount: number;
  paidDate: string;
  paymentMode: PaymentMode;
  referenceNo?: string;
  notes?: string;
}

export type PartyPaymentDirection = "paid" | "received";

export interface PartyPayment {
  id: string;
  partyId: string;
  direction: PartyPaymentDirection;
  amount: string;
  paidDate: string;
  paymentMode: PaymentMode;
  referenceNo?: string;
  notes?: string;
  createdAt: string;
}

export interface CreatePartyPaymentDto {
  direction: PartyPaymentDirection;
  amount: number;
  paidDate: string;
  paymentMode: PaymentMode;
  referenceNo?: string;
  notes?: string;
}

export interface PurchasePaymentInvoicePaymentEntry {
  paidDate: string;
  amount: string;
  paymentMode: PaymentMode;
  referenceNo?: string;
  notes?: string;
}

export interface PurchasePaymentInvoiceRow {
  invoice_id: string;
  invoice_no: string;
  invoice_date: string;
  status: string;
  party_id: string;
  party_name: string;
  total_amount: string;
  paid_amount: string;
  balance_amount: string;
  payments: PurchasePaymentInvoicePaymentEntry[];
}

export interface PurchasePaymentsReportResult {
  invoices: PurchasePaymentInvoiceRow[];
}

export interface PaySupplierDto {
  partyId: string;
  amount: number;
  paidDate: string;
  paymentMode: PaymentMode;
  referenceNo?: string;
  notes?: string;
}

export type PayCustomerDto = PaySupplierDto;

export interface PaySupplierResult {
  partyId: string;
  partyName: string;
  totalAmount: string;
  applied: { invoiceId: string; invoiceNo: string; amount: string; newStatus: InvoiceStatus }[];
  advanceAmount: string | null;
}

export interface Expense {
  id: string;
  category: string;
  description?: string;
  amount: string;
  expenseDate: string;
  paymentMode: PaymentMode;
  vehicleId?: string;
  tripId?: string;
  paidBy?: "owner" | "driver" | "renter";
  notes?: string;
  createdAt: string;
}

// Standalone, freeform "log a payment to/from anyone" record — not tied to
// any Party/invoice; payer/payee are plain text.
export interface Transaction {
  id: string;
  transactionDate: string;
  payerName: string;
  payeeName: string;
  bankName?: string;
  paymentMode: PaymentMode;
  amount: string;
  remark?: string;
  createdAt: string;
}

export interface TransactionPage {
  rows: Transaction[];
  total: number;
  page: number;
  pageSize: number;
}

export function normalizeTransactionPage(response: unknown, requestedPage = 1): TransactionPage {
  const pageSize = 50;
  if (Array.isArray(response)) {
    const start = (requestedPage - 1) * pageSize;
    return {
      rows: response.slice(start, start + pageSize) as Transaction[],
      total: response.length,
      page: requestedPage,
      pageSize,
    };
  }

  if (typeof response === "object" && response !== null) {
    const value = response as Record<string, unknown>;
    if (Array.isArray(value.rows)) {
      return {
        rows: value.rows as Transaction[],
        total: typeof value.total === "number" ? value.total : value.rows.length,
        page: typeof value.page === "number" ? value.page : requestedPage,
        pageSize: typeof value.pageSize === "number" ? value.pageSize : pageSize,
      };
    }
  }

  throw new Error("Invalid transactions response from the server.");
}

export interface CreateTransactionDto {
  transactionDate: string;
  payerName: string;
  payeeName: string;
  bankName?: string;
  paymentMode: PaymentMode;
  amount: number;
  remark?: string;
}

export const api = {
  listCompanies: (email: string) => request<CompanyChoice[]>("/auth/companies", {
    method: "POST",
    body: JSON.stringify({ email }),
  }),

  passwordLogin: (email: string, tenantId: string, password: string) =>
    request<{ user: AuthUser }>("/auth/password/login", {
      method: "POST",
      body: JSON.stringify({ email, tenantId, password }),
    }),

  requestOtp: (email: string, tenantId?: string) => request<{ message: string }>("/auth/otp/request", {
    method: "POST",
    body: JSON.stringify({ email, tenantId }),
  }),

  verifyOtp: (email: string, otp: string, tenantId?: string) => request<{ user: AuthUser }>("/auth/otp/verify", {
    method: "POST",
    body: JSON.stringify({ email, otp, tenantId }),
  }),

  // Re-authenticates into another company the same email already has an active
  // account in — no password/OTP re-entry needed while the current session is valid.
  switchCompany: (tenantId: string) =>
    request<{ user: AuthUser }>("/auth/switch-company", { method: "POST", body: JSON.stringify({ tenantId }) })
      .finally(clearCache),

  logout: () => request<{ message: string }>("/auth/logout", { method: "POST" }).finally(clearCache),
  getMe: () => cachedRequest<AuthUser>("/auth/me", SESSION_TTL),
  updateMe: (dto: { name?: string; email?: string }) =>
    request<AuthUser>("/auth/me", { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/auth/me")),
  setPassword: (password: string) =>
    request<{ message: string }>("/auth/password", { method: "PATCH", body: JSON.stringify({ password }) }),

  sendContactMessage: (dto: { name: string; email: string; type: "contact" | "feedback"; message: string }) =>
    request<{ message: string }>("/contact", { method: "POST", body: JSON.stringify(dto) }),

  registerTenant: (dto: {
    companyName: string;
    legalName: string;
    address?: string;
    contactEmail?: string;
    pan?: string;
    ownerName: string;
    ownerPhone?: string;
    ownerEmail: string;
    password: string;
    businessType?: "retail" | "vehicle_rental";
    rentalInvoicePrefix?: string;
    defaultPricingUnit?: "per_day" | "per_km" | "per_hour" | "fixed_package";
    gstEnabled?: boolean;
    gstRate?: number;
    reminderLeadDays?: number;
  }) => request<{ tenant: TenantSummary; owner: Partial<AuthUser> }>("/tenants/register", {
    method: "POST",
    body: JSON.stringify(dto),
  }),

  getMyTenant: () => cachedRequest<TenantSummary>("/tenants/me", SESSION_TTL),
  updateMyTenant: (dto: Partial<TenantSummary>) =>
    request<TenantSummary>("/tenants/me", { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/tenants/me")),
  disableMyTenant: () =>
    request<{ message: string }>("/tenants/me/disable", { method: "POST" }).finally(() => invalidate("/tenants/me")),

  getAuditLogs: () => request<AuditLogEntry[]>("/audit-logs"),

  // Parties (customers/suppliers)
  getCachedParties: (partyType?: PartyType) =>
    readCachedResponse<Party[]>(`/parties${partyType ? `?partyType=${partyType}` : ""}`),
  listParties: (partyType?: PartyType) => cachedRequest<Party[]>(`/parties${partyType ? `?partyType=${partyType}` : ""}`),
  getParty: (id: string) => request<Party>(`/parties/${id}`),
  getPartyNextNumbers: (id: string, invoiceType: "sales" | "purchase") =>
    request<{ invoiceNo: string; poNo: string }>(`/parties/${id}/next-numbers?invoiceType=${invoiceType}`),
  createParty: (dto: Partial<Party>) => request<Party>("/parties", { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/parties")),
  updateParty: (id: string, dto: Partial<Party>) => request<Party>(`/parties/${id}`, { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/parties")),
  deleteParty: (id: string) => request<{ id: string } | Party>(`/parties/${id}`, { method: "DELETE" }).finally(() => invalidate("/parties")),
  reactivateParty: (id: string) => request<Party>(`/parties/${id}/reactivate`, { method: "POST" }).finally(() => invalidate("/parties")),
  updateFarmerCode: (id: string, farmerCode: string) =>
    request<Party>(`/parties/${id}/farmer-code`, { method: "PATCH", body: JSON.stringify({ farmerCode }) }).finally(() => invalidate("/parties")),
  listPartyPayments: (id: string) => cachedRequest<PartyPayment[]>(`/parties/${id}/payments`),
  recordPartyPayment: (id: string, dto: CreatePartyPaymentDto) =>
    request<PartyPayment>(`/parties/${id}/payments`, { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/parties", "/reports/party")),

  // Items
  listItems: () => cachedRequest<Item[]>("/items"),
  getItem: (id: string) => request<Item>(`/items/${id}`),
  createItem: (dto: {
    name: string;
    uom: string;
    defaultRate?: number;
    hsnCode?: string;
    gstRate?: number;
    salePrice?: number;
    openingStock?: number;
    lowStockAlertQty?: number;
  }) => request<Item>("/items", { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/items")),
  updateItem: (id: string, dto: Partial<{
    name: string; uom: string; defaultRate: number; hsnCode: string; gstRate: number;
    salePrice: number; lowStockAlertQty: number; isActive: boolean;
  }>) => request<Item>(`/items/${id}`, { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/items")),
  deleteItem: (id: string) =>
    request<{ id: string } | Item>(`/items/${id}`, { method: "DELETE" }).finally(() => invalidate("/items")),
  reactivateItem: (id: string) =>
    request<Item>(`/items/${id}/reactivate`, { method: "POST" }).finally(() => invalidate("/items")),

  // Sales Invoices (to a customer)
  listSalesInvoices: (filters?: { partyId?: string; status?: InvoiceStatus }) => {
    const params = new URLSearchParams(filters as Record<string, string>).toString();
    return cachedRequest<Invoice[]>(`/sales-invoices${params ? `?${params}` : ""}`, LIST_TTL);
  },
  getCachedSalesInvoices: () => readCachedResponse<Invoice[]>("/sales-invoices"),
  listSalesInvoicePage: (page: number) => cachedRequest<InvoicePage>(`/sales-invoices?page=${page}`, LIST_TTL),
  getCachedSalesInvoicePage: (page: number) => readCachedResponse<InvoicePage>(`/sales-invoices?page=${page}`),
  getSalesInvoice: (id: string) => request<Invoice>(`/sales-invoices/${id}`),
  createSalesInvoice: (dto: CreateSalesInvoiceDto) =>
    request<Invoice>("/sales-invoices", { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/sales-invoices", "/reports/dashboard")),
  updateSalesInvoice: (id: string, dto: CreateSalesInvoiceDto) =>
    request<Invoice>(`/sales-invoices/${id}`, { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/sales-invoices", "/reports/dashboard")),
  deleteSalesInvoice: (id: string) =>
    request<{ id: string }>(`/sales-invoices/${id}`, { method: "DELETE" }).finally(() => invalidate("/sales-invoices", "/reports/dashboard", "/items")),
  sendSalesInvoice: (id: string) =>
    request<Invoice>(`/sales-invoices/${id}/send`, { method: "POST" }).finally(() => invalidate("/sales-invoices")),
  addSalesInvoicePayment: (id: string, dto: CreatePaymentDto) =>
    request<Invoice>(`/sales-invoices/${id}/payments`, { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/sales-invoices", "/reports/dashboard")),
  payCustomer: (dto: PayCustomerDto) =>
    request<PaySupplierResult>("/sales-invoices/pay-customer", { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/sales-invoices", "/reports/dashboard", "/parties")),

  // Purchase Invoices (from a supplier)
  listPurchaseInvoices: (filters?: { partyId?: string; status?: InvoiceStatus }) => {
    const params = new URLSearchParams(filters as Record<string, string>).toString();
    return cachedRequest<Invoice[]>(`/purchase-invoices${params ? `?${params}` : ""}`, LIST_TTL);
  },
  getCachedPurchaseInvoices: () => readCachedResponse<Invoice[]>("/purchase-invoices"),
  listPurchaseInvoicePage: (page: number) => cachedRequest<InvoicePage>(`/purchase-invoices?page=${page}`, LIST_TTL),
  getCachedPurchaseInvoicePage: (page: number) => readCachedResponse<InvoicePage>(`/purchase-invoices?page=${page}`),
  getPurchaseInvoice: (id: string) => request<Invoice>(`/purchase-invoices/${id}`),
  createPurchaseInvoice: (dto: CreateInvoiceDto) =>
    request<Invoice>("/purchase-invoices", { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/purchase-invoices", "/reports/dashboard")),
  updatePurchaseInvoice: (id: string, dto: CreateInvoiceDto) =>
    request<Invoice>(`/purchase-invoices/${id}`, { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/purchase-invoices", "/reports/dashboard")),
  deletePurchaseInvoice: (id: string) =>
    request<{ id: string }>(`/purchase-invoices/${id}`, { method: "DELETE" }).finally(() => invalidate("/purchase-invoices", "/reports/dashboard", "/items")),
  sendPurchaseInvoice: (id: string) =>
    request<Invoice>(`/purchase-invoices/${id}/send`, { method: "POST" }).finally(() => invalidate("/purchase-invoices")),
  addPurchaseInvoicePayment: (id: string, dto: CreatePaymentDto) =>
    request<Invoice>(`/purchase-invoices/${id}/payments`, { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/purchase-invoices", "/reports/dashboard")),
  paySupplier: (dto: PaySupplierDto) =>
    request<PaySupplierResult>("/purchase-invoices/pay-supplier", { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/purchase-invoices", "/reports/dashboard", "/reports/purchase-payments", "/parties")),

  // Expenses
  listExpenses: (vehicleId?: string, tripId?: string) => {
    const params = new URLSearchParams();
    if (vehicleId) params.set("vehicleId", vehicleId);
    if (tripId) params.set("tripId", tripId);
    const query = params.toString();
    return cachedRequest<Expense[]>(`/expenses${query ? `?${query}` : ""}`, LIST_TTL);
  },
  createExpense: (dto: { category: string; description?: string; amount: number; expenseDate: string; paymentMode: PaymentMode; vehicleId?: string }) =>
    request<Expense>("/expenses", { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/expenses", "/rental-expenses", "/reports/dashboard")),
  updateExpense: (id: string, dto: { category: string; description?: string; amount: number; expenseDate: string; paymentMode: PaymentMode; vehicleId?: string }) =>
    request<Expense>(`/expenses/${id}`, { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/expenses", "/rental-expenses", "/reports/dashboard")),
  deleteExpense: (id: string) =>
    request<{ id: string }>(`/expenses/${id}`, { method: "DELETE" }).finally(() => invalidate("/expenses", "/rental-expenses", "/reports/dashboard")),

  // Transactions (standalone, freeform payer/payee ledger)
  listTransactions: (page = 1) =>
    cachedRequest<unknown>(`/transactions?page=${page}`, LIST_TTL)
      .then((response) => normalizeTransactionPage(response, page)),
  suggestTransactionNames: (field: TransactionSuggestionField, query: string) =>
    request<{ name: string }[]>(`/transactions/suggestions?field=${field}&q=${encodeURIComponent(query)}`),
  createTransaction: (dto: CreateTransactionDto) =>
    request<Transaction>("/transactions", { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/transactions")),
  updateTransaction: (id: string, dto: CreateTransactionDto) =>
    request<Transaction>(`/transactions/${id}`, { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/transactions")),
  deleteTransaction: (id: string) =>
    request<{ id: string }>(`/transactions/${id}`, { method: "DELETE" }).finally(() => invalidate("/transactions")),

  // Drivers
  getCachedDrivers: () => readCachedResponse<Driver[]>("/drivers"),
  listDrivers: () => cachedRentalRecords<Driver>("drivers", "/drivers", REF_TTL),
  createDriver: (dto: { name: string; licenceNo?: string; phone?: string }) =>
    request<Driver>("/drivers", { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/drivers")),
  updateDriver: (id: string, dto: Partial<Driver>) =>
    request<Driver>(`/drivers/${id}`, { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/drivers")),
  deleteDriver: (id: string) =>
    request<{ id: string } | Driver>(`/drivers/${id}`, { method: "DELETE" }).finally(() => invalidate("/drivers")),
  reactivateDriver: (id: string) =>
    request<Driver>(`/drivers/${id}/reactivate`, { method: "POST" }).finally(() => invalidate("/drivers")),

  listVehicles: () => cachedRentalRecords<Vehicle>("vehicles", "/vehicles", REF_TTL),
  createVehicle: (dto: { vehicleNo: string; name?: string; loadCapacity?: string }) =>
    request<Vehicle>("/vehicles", { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/vehicles")),
  updateVehicle: (id: string, dto: Partial<Vehicle>) =>
    request<Vehicle>(`/vehicles/${id}`, { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/vehicles")),
  deleteVehicle: (id: string) =>
    request<{ id: string } | Vehicle>(`/vehicles/${id}`, { method: "DELETE" }).finally(() => invalidate("/vehicles")),
  reactivateVehicle: (id: string) =>
    request<Vehicle>(`/vehicles/${id}/reactivate`, { method: "POST" }).finally(() => invalidate("/vehicles")),
  listVehicleDocuments: (vehicleId: string) =>
    cachedRequest<VehicleDocument[]>(`/vehicles/${vehicleId}/documents`, LIST_TTL),
  createVehicleDocument: (vehicleId: string, dto: { documentType: string; documentNumber?: string; fileName?: string; fileData: string }) =>
    request<VehicleDocument>(`/vehicles/${vehicleId}/documents`, { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate(`/vehicles/${vehicleId}/documents`)),

  listRenters: () => cachedRentalRecords<RentalRenter>("renters", "/renters", LIST_TTL),
  createRenter: (dto: { name: string; phone?: string; alternatePhone?: string; address?: string; renterType?: "individual" | "company"; notes?: string; doNotRent?: boolean }) =>
    request<RentalRenter>("/renters", { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/renters")),
  updateRenter: (id: string, dto: { name: string; phone?: string; alternatePhone?: string; address?: string; renterType?: "individual" | "company"; notes?: string; doNotRent?: boolean }) =>
    request<RentalRenter>(`/renters/${id}`, { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/renters", "/trips")),
  deleteRenter: (id: string) =>
    request<{ id: string }>(`/renters/${id}`, { method: "DELETE" }).finally(() => invalidate("/renters", "/trips")),
  listRentalTrips: () => cachedRentalRecords<RentalTrip>("trips", "/trips", LIST_TTL),
  getCachedRentalRecords: <T extends object>(
    tenantId: string,
    collection: RentalRecordCollection,
  ) => readCachedRentalRecords<T>(tenantId, collection),
  cacheRentalRecords: <T extends object>(
    tenantId: string,
    collection: RentalRecordCollection,
    records: T[],
  ) => cacheLatestRentalRecords(tenantId, collection, records),
  listRentalTripPayments: (tripId: string) =>
    request<RentalTripPayment[]>(`/trips/${tripId}/payments`),
  createRentalTripPayment: (tripId: string, dto: { amount: string; paymentDate: string; paymentMode: RentalTripPayment["payment_mode"]; referenceNo?: string; notes?: string }) =>
    request<RentalTripPayment>(`/trips/${tripId}/payments`, { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/trips", "/renters")),
  createRentalTrip: (dto: { renterId: string; vehicleId: string; driverId?: string; selfDrive?: boolean; pickupLocation?: string; destination?: string; startsAt: string; expectedEndAt: string; finalAmount: string; paymentStatus?: "paid" | "unpaid"; advanceReceived?: string; securityDeposit?: string; paymentDate?: string; paymentMode?: string; notes?: string }) =>
    request<RentalTrip>("/trips", { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/trips", "/renters")),
  updateRentalTripStatus: (id: string, dto: { status: "ongoing" | "completed" | "cancelled"; actualEndAt?: string; kmDriven?: string }) =>
    request<RentalTrip>(`/trips/${id}/status`, { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/trips")),
  updateRentalTrip: (id: string, dto: { renterId: string; vehicleId: string; driverId?: string; selfDrive: boolean; pickupLocation?: string; destination?: string; startsAt: string; expectedEndAt: string; finalAmount: string; advanceReceived?: string; securityDeposit?: string; notes?: string }) =>
    request<RentalTrip>(`/trips/${id}`, { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/trips")),
  deleteRentalTrip: (id: string) =>
    request<{ id: string }>(`/trips/${id}`, { method: "DELETE" }).finally(() => invalidate("/trips")),
  listRentalMaintenance: () => cachedRentalRecords<RentalMaintenance>("maintenance", "/maintenance", LIST_TTL),
  createRentalMaintenance: (dto: { vehicleId: string; maintenanceType: string; maintenanceDate: string; cost: string; description?: string; status?: "in_progress" | "completed"; nextServiceDate?: string }) =>
    request<RentalMaintenance>("/maintenance", { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/maintenance", "/vehicles")),
  updateRentalMaintenance: (id: string, dto: { vehicleId: string; maintenanceType: string; maintenanceDate: string; cost: string; description?: string; status?: "in_progress" | "completed"; nextServiceDate?: string }) =>
    request<RentalMaintenance>(`/maintenance/${id}`, { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/maintenance", "/vehicles")),
  deleteRentalMaintenance: (id: string) =>
    request<{ id: string }>(`/maintenance/${id}`, { method: "DELETE" }).finally(() => invalidate("/maintenance", "/vehicles")),
  updateRentalMaintenanceStatus: (id: string, status: "in_progress" | "completed") =>
    request<RentalMaintenance>(`/maintenance/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }).finally(() => invalidate("/maintenance", "/vehicles")),
  listRentalExpenses: (filters?: { vehicleId?: string; tripId?: string }) => {
    if (filters?.vehicleId || filters?.tripId) {
      const params = new URLSearchParams();
      if (filters.vehicleId) params.set("vehicleId", filters.vehicleId);
      if (filters.tripId) params.set("tripId", filters.tripId);
      return request<RentalExpense[]>(`/rental-expenses?${params.toString()}`);
    }
    return cachedRentalRecords<RentalExpense>("expenses", "/rental-expenses", LIST_TTL);
  },
  createRentalExpense: (dto: { tripId?: string; vehicleId?: string; expenseDate: string; category: string; amount: string; paidBy: "owner" | "driver" | "renter"; paymentMode: string; notes?: string }) =>
    request<RentalExpense>("/rental-expenses", { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/rental-expenses", "/trips")),
  updateRentalExpense: (id: string, dto: { tripId?: string; vehicleId?: string; expenseDate: string; category: string; amount: string; paidBy: "owner" | "driver" | "renter"; paymentMode: string; notes?: string }) =>
    request<RentalExpense>(`/rental-expenses/${id}`, { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/rental-expenses", "/trips")),
  deleteRentalExpense: (id: string) =>
    request<{ id: string }>(`/rental-expenses/${id}`, { method: "DELETE" }).finally(() => invalidate("/rental-expenses", "/trips")),
  listDriverPayouts: () => cachedRentalRecords<DriverPayout>("driver-payouts", "/driver-payouts", LIST_TTL),
  createDriverPayout: (dto: { driverId: string; tripIds: string[]; periodFrom: string; periodTo: string; basePay?: string; tripAllowances?: string; advancesDeducted?: string; netPaid: string; paymentDate: string; paymentMode: string; notes?: string }) =>
    request<DriverPayout>("/driver-payouts", { method: "POST", body: JSON.stringify(dto) }).finally(() => invalidate("/driver-payouts")),
  updateDriverPayout: (id: string, dto: { driverId: string; tripIds: string[]; periodFrom: string; periodTo: string; basePay?: string; tripAllowances?: string; advancesDeducted?: string; netPaid: string; paymentDate: string; paymentMode: string; notes?: string }) =>
    request<DriverPayout>(`/driver-payouts/${id}`, { method: "PATCH", body: JSON.stringify(dto) }).finally(() => invalidate("/driver-payouts")),
  deleteDriverPayout: (id: string) =>
    request<{ id: string }>(`/driver-payouts/${id}`, { method: "DELETE" }).finally(() => invalidate("/driver-payouts")),

  // Warm the cache with reference + session data so it's ready across the app on load.
  prefetch: () => {
    const noop = () => undefined;
    cachedRequest<AuthUser>("/auth/me", SESSION_TTL).catch(noop);
    cachedRequest<TenantSummary>("/tenants/me", SESSION_TTL).catch(noop);
    cachedRequest<Party[]>("/parties").catch(noop);
    cachedRequest<Party[]>("/parties?partyType=customer").catch(noop);
    cachedRequest<Party[]>("/parties?partyType=supplier").catch(noop);
    cachedRequest<Item[]>("/items").catch(noop);
    cachedRequest<Driver[]>("/drivers").catch(noop);
    cachedRequest<Vehicle[]>("/vehicles").catch(noop);
    cachedRequest<InvoicePage>("/sales-invoices?page=1", LIST_TTL).catch(noop);
    cachedRequest<InvoicePage>("/purchase-invoices?page=1", LIST_TTL).catch(noop);
  },

  // Reports
  getDashboardKpis: () => cachedRequest<DashboardKpis>("/reports/dashboard", LIST_TTL),
  getRentalDashboardKpis: () => cachedRequest<RentalDashboardKpis>("/reports/rental-dashboard", LIST_TTL),
  getSalesReport: (params?: { from?: string; to?: string; partyId?: string }) =>
    request<ReportInvoiceRow[]>(`/reports/sales${params ? "?" + new URLSearchParams(Object.fromEntries(Object.entries(params).filter(([,v]) => v !== undefined)) as Record<string,string>).toString() : ""}`),
  getPurchasesReport: (params?: { from?: string; to?: string; partyId?: string }) =>
    request<ReportInvoiceRow[]>(`/reports/purchases${params ? "?" + new URLSearchParams(Object.fromEntries(Object.entries(params).filter(([,v]) => v !== undefined)) as Record<string,string>).toString() : ""}`),
  getPurchasePaymentsReport: (params?: { from?: string; to?: string; partyId?: string }) =>
    request<PurchasePaymentsReportResult>(`/reports/purchase-payments${params ? "?" + new URLSearchParams(Object.fromEntries(Object.entries(params).filter(([,v]) => v !== undefined)) as Record<string,string>).toString() : ""}`),
  getStockSummary: () => request<StockSummaryRow[]>("/reports/stock-summary"),
  getOutstandingReport: (type: "receivable" | "payable") =>
    request<ReportInvoiceRow[]>(`/reports/outstanding?type=${type}`),
  getProfitLoss: (params?: { from?: string; to?: string }) =>
    request<ProfitLoss>(`/reports/profit-loss${params ? "?" + new URLSearchParams(params as Record<string,string>).toString() : ""}`),
  getExpensesReport: (params?: { from?: string; to?: string; vehicleId?: string; tripId?: string }) =>
    request<{ rows: ExpenseReportRow[]; categoryTotals: { category: string; total: string }[]; vehicleTotals: { vehicle_id: string; vehicle_no: string; total: string }[] }>(
      `/reports/expenses${params ? "?" + new URLSearchParams(params as Record<string,string>).toString() : ""}`,
    ),
  getTransactionsReport: (params?: { from?: string; to?: string; payerName?: string; payeeName?: string; bankName?: string; paymentMode?: string }) =>
    request<{ rows: TransactionReportRow[] }>(
      `/reports/transactions${params ? "?" + new URLSearchParams(Object.fromEntries(Object.entries(params).filter(([, v]) => v))).toString() : ""}`,
    ),
  getPartyLedger: (partyId: string) => request<PartyLedger>(`/reports/party/${partyId}/ledger`),

  // Team members
  listUsers: () => request<TeamMember[]>("/users"),
  inviteUser: (dto: { name: string; email: string; phone?: string; role: AuthUser["role"] }) =>
    request<TeamMember>("/users", { method: "POST", body: JSON.stringify(dto) }),
  updateUser: (id: string, dto: { role?: AuthUser["role"]; isActive?: boolean }) =>
    request<TeamMember>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(dto) }),
};
