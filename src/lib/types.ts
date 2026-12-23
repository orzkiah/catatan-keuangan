// Bentuk data dari API (lihat server/src/modules/*).

export type TxType = 'INCOME' | 'EXPENSE' | 'TRANSFER' | 'ADJUSTMENT';
export type TxStatus = 'COMPLETED' | 'PENDING';
export type PaymentMethod = 'CASH' | 'DEBIT' | 'CREDIT' | 'TRANSFER' | 'EWALLET' | 'QRIS' | 'OTHER';
export type AccountType = 'CASH' | 'BANK' | 'EWALLET' | 'DIGITAL_WALLET' | 'SAVINGS' | 'CREDIT_CARD';
export type CategoryType = 'INCOME' | 'EXPENSE';

export type User = {
  id: string;
  name: string;
  email: string;
  currency: string;
  dateFormat: string;
  /** Tanggal gajian 1–28; tidak ada pada respons server versi lama. */
  paydayDay?: number;
  theme: 'SYSTEM' | 'LIGHT' | 'DARK';
  /** Jalur relatif ke API, atau null bila belum ada foto */
  avatarUrl: string | null;
  createdAt: string;
};

export type AuthResponse = { user: User; accessToken: string; refreshToken: string };

export type RefShort = { id: string; name: string; color: string; icon: string };

export type Account = {
  id: string;
  name: string;
  type: AccountType;
  initialBalance: number;
  balance: number;
  description: string | null;
  color: string;
  icon: string;
  isArchived: boolean;
  createdAt: string;
};

export type Category = {
  id: string;
  name: string;
  type: CategoryType;
  color: string;
  icon: string;
  isSystem: boolean;
  subcategories: { id: string; name: string }[];
  total: number;
  count: number;
  percentage: number;
  transactionCount: number;
};

export type Transaction = {
  id: string;
  type: TxType;
  name: string;
  amount: number;
  date: string;
  time: string;
  account: RefShort;
  toAccount: RefShort | null;
  category: (RefShort & { type: CategoryType }) | null;
  subcategory: { id: string; name: string } | null;
  paymentMethod: PaymentMethod | null;
  note: string | null;
  status: TxStatus;
  adjustmentSign: number | null;
  tags: string[];
  recurring?: { id: string; kind: string } | null;
  occurrenceDate?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TransactionList = {
  items: Transaction[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  summary: { income: number; expense: number; transfer: number; net: number };
  /** Total per hari dari seluruh transaksi hari itu, bukan hanya yang ada di halaman ini; tidak ada pada server versi lama. */
  days?: { date: string; income: number; expense: number }[];
};

export type SafeToSpend = {
  amount: number;
  daily: number;
  spentToday: number;
  balance: number;
  bills: number;
  payday: string;
  days: number;
  basis: 'SALARY' | 'MONTH_END';
};

export type Dashboard = {
  period: { from: string; to: string };
  previousPeriod: { from: string; to: string };
  totalBalance: number;
  income: number;
  expense: number;
  net: number;
  transfer: number;
  transactionCount: number;
  expenseRatio: number | null;
  totalSavings: number;
  thisMonth: { income: number; expense: number; count: number };
  budget: null | {
    month: string;
    limit: number;
    spent: number;
    remaining: number;
    percentage: number;
    categories: { category: RefShort; limit: number; spent: number; remaining: number; percentage: number }[];
  };
  comparison: {
    income: { previous: number; changePct: number | null };
    expense: { previous: number; changePct: number | null };
    net: { previous: number };
  };
  charts: {
    /** `from` = awal periode gajian; tidak ada pada respons server versi lama. */
    monthly: { month: string; from?: string; income: number; expense: number }[];
    categoryBreakdown: { category: RefShort; total: number; percentage: number }[];
    balanceTrend: { date: string; balance: number }[];
    /** Saldo sebelum hari pertama periode; tidak ada pada respons server versi lama. */
    startBalance?: number;
  };
  recent: Transaction[];
  /** Ringkasan otomatis; bisa kosong (server lama/cache lama tidak mengirimnya). */
  insights?: Insight[];
  /** Tidak ada pada respons server versi lama. */
  safeToSpend?: SafeToSpend;
};

export type Mutation = {
  id: string;
  type: TxType;
  name: string;
  date: string;
  time: string;
  amount: number;
  delta: number;
  balanceAfter: number;
  category: { name: string; color: string; icon: string } | null;
  counterpart: string | null;
};

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  CASH: 'Uang tunai',
  BANK: 'Rekening bank',
  EWALLET: 'E-wallet',
  DIGITAL_WALLET: 'Dompet digital',
  SAVINGS: 'Rekening tabungan',
  CREDIT_CARD: 'Kartu kredit',
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Tunai',
  DEBIT: 'Kartu debit',
  CREDIT: 'Kartu kredit',
  TRANSFER: 'Transfer bank',
  EWALLET: 'E-wallet',
  QRIS: 'QRIS',
  OTHER: 'Lainnya',
};

export const TX_TYPE_LABEL: Record<TxType, string> = {
  INCOME: 'Pemasukan',
  EXPENSE: 'Pengeluaran',
  TRANSFER: 'Transfer',
  ADJUSTMENT: 'Penyesuaian saldo',
};

export type BudgetLine = { category: RefShort; limit: number; spent: number; remaining: number; percentage: number };

export type BudgetStatus = {
  month: string;
  income: number;
  expense: number;
  budget: null | {
    id: string;
    limit: number;
    spent: number;
    remaining: number;
    percentage: number;
    daysLeft: number;
    dailyAllowance: number;
    maxSpending: number | null;
    maxSpendingExceeded: boolean;
    savingTarget: number | null;
    saved: number;
    savingPercentage: number | null;
    allocated: number;
    categories: BudgetLine[];
  };
};

export type AppNotification = {
  id: string;
  type: 'BUDGET_THRESHOLD' | 'BUDGET_EXCEEDED' | 'BILL_DUE' | 'INSTALLMENT_UNPAID' | 'GOAL_BEHIND' | 'DAILY_REMINDER' | 'MONTHLY_SUMMARY';
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: string;
};

export type GoalStatus = 'ACTIVE' | 'ACHIEVED' | 'ARCHIVED';

export type SavingsGoal = {
  id: string;
  name: string;
  targetAmount: number;
  collected: number;
  remaining: number;
  percentage: number;
  deadline: string | null;
  daysLeft: number | null;
  status: GoalStatus;
  color: string;
  icon: string;
  savingsAccount: { id: string; name: string };
  /** Rata-rata setoran bersih per bulan, 3 bulan terakhir */
  monthlyAverage: number;
  monthsToGo: number | null;
  estimatedDate: string | null;
  requiredPerMonth: number | null;
  onTrack: boolean | null;
  createdAt: string;
};

export type SavingsEntry = { id: string; kind: 'DEPOSIT' | 'WITHDRAW'; amount: number; date: string; transactionId: string; note: string | null; account: string };

export type DebtKind = 'PAYABLE' | 'RECEIVABLE';
export type DebtStatus = 'ACTIVE' | 'PAID' | 'OVERDUE';

export type Debt = {
  id: string;
  kind: DebtKind;
  counterparty: string;
  principal: number;
  paid: number;
  remaining: number;
  percentage: number;
  /** Total yang dibayar (pokok + bunga); tidak ada pada server versi lama. */
  total?: number;
  interest?: number;
  provider?: string | null;
  installmentAmount?: number | null;
  startDate: string;
  dueDate: string | null;
  isInstallment: boolean;
  installmentCount: number | null;
  installmentsPaid: number;
  overdueCount: number;
  nextPayment: { id: string; dueDate: string; amount: number } | null;
  /** Semua cicilan yang belum dibayar sampai ±40 hari ke depan, termasuk yang terlambat; tidak ada pada server versi lama. */
  dueSoon?: { dueDate: string; amount: number }[];
  account: { id: string; name: string } | null;
  note: string | null;
  status: DebtStatus;
  createdAt: string;
};

export type DebtPayment = { id: string; dueDate: string; amount: number; status: 'SCHEDULED' | 'PAID'; paidAt: string | null; transactionId: string | null };

export const DEBT_KIND_LABEL: Record<DebtKind, string> = { PAYABLE: 'Utang', RECEIVABLE: 'Piutang' };
export const DEBT_STATUS_LABEL: Record<DebtStatus, string> = { ACTIVE: 'Berjalan', PAID: 'Lunas', OVERDUE: 'Terlambat' };

// ── Laporan (tahap 9) ──
export type ReportType = 'summary' | 'income' | 'expense' | 'cashflow' | 'balance' | 'category' | 'budget' | 'savings' | 'debts' | 'account';
export type ReportFormat = 'money' | 'number' | 'percent' | 'text' | 'date' | 'change';
export type ReportSummaryItem = { key: string; label: string; value: number | string | null; format: ReportFormat; previous?: number | null; changePct?: number | null; hint?: string };
export type ReportColumn = { key: string; label: string; format: ReportFormat; align?: 'left' | 'right' };
export type ReportChart =
  | { kind: 'bars'; series: { key: string; label: string; color: string }[]; points: { label: string; values: number[] }[] }
  | { kind: 'line'; points: { label: string; value: number }[] }
  | { kind: 'donut'; items: { label: string; value: number; color: string }[] };
export type Report = {
  type: ReportType;
  title: string;
  period: { from: string; to: string; label: string };
  previousPeriod: { from: string; to: string; label: string } | null;
  summary: ReportSummaryItem[];
  chart: ReportChart | null;
  table: { title: string; columns: ReportColumn[]; rows: Record<string, unknown>[]; totals?: Record<string, unknown> } | null;
  transactions: Transaction[] | null;
  transactionsTruncated: boolean;
};

export type Attachment = { id: string; fileName: string; mimeType: string; size: number; isImage: boolean; url: string; createdAt: string };

export type ImportResult = {
  dryRun: boolean;
  total: number;
  imported: number;
  ready?: number;
  duplicates: number;
  failed: { row: number; message: string }[];
  preview?: { row: number; date: string; type: string; name: string; amount: number; account: string }[];
};

// ---- Tahap 10: transaksi berulang, kalender, catatan, preferensi notifikasi ----
export type Frequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
export type RecurringMode = 'AUTO' | 'REMINDER';
export type RecurringKind = 'SALARY' | 'BILL' | 'INSTALLMENT' | 'SUBSCRIPTION' | 'RENT' | 'OTHER' | 'ARISAN';
export const FREQUENCY_LABEL: Record<Frequency, string> = { DAILY: 'Harian', WEEKLY: 'Mingguan', MONTHLY: 'Bulanan', YEARLY: 'Tahunan' };
export const FREQUENCY_UNIT: Record<Frequency, string> = { DAILY: 'hari', WEEKLY: 'minggu', MONTHLY: 'bulan', YEARLY: 'tahun' };
export const RECURRING_KIND_LABEL: Record<RecurringKind, string> = {
  SALARY: 'Gaji',
  BILL: 'Tagihan',
  INSTALLMENT: 'Cicilan',
  SUBSCRIPTION: 'Langganan',
  RENT: 'Sewa',
  OTHER: 'Lainnya',
  ARISAN: 'Arisan',
};

type Ref = { id: string; name: string; color?: string; icon?: string };
export type Recurring = {
  id: string;
  name: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amount: number;
  account: Ref;
  toAccount: Ref | null;
  category: (Ref & { type: CategoryType }) | null;
  subcategory: { id: string; name: string } | null;
  paymentMethod: PaymentMethod | null;
  note: string | null;
  frequency: Frequency;
  interval: number;
  startDate: string;
  endDate: string | null;
  mode: RecurringMode;
  kind: RecurringKind;
  arisanMembers?: number | null;
  arisanTurn?: number | null;
  isActive: boolean;
  nextDate: string | null;
  unpaidDates: string[];
  lastPaidDate: string | null;
  paidCount: number;
};

export type ScheduleStatus = 'PAID' | 'UPCOMING' | 'DUE_TODAY' | 'OVERDUE';
export const SCHEDULE_STATUS_LABEL: Record<ScheduleStatus, string> = { PAID: 'Sudah dibayar', UPCOMING: 'Belum dibayar', DUE_TODAY: 'Jatuh tempo hari ini', OVERDUE: 'Terlambat' };
export type CalendarSchedule = {
  id: string;
  source: 'RECURRING' | 'DEBT' | 'GOAL';
  kind: string;
  title: string;
  date: string;
  amount: number | null;
  status: ScheduleStatus;
  tone: 'income' | 'bill' | 'saving' | 'transfer';
  mode?: RecurringMode;
  recurringId?: string;
  debtId?: string;
  paymentId?: string;
  goalId?: string;
  transactionId?: string | null;
};
export type CalendarDay = { date: string; income: number; expense: number; transfer: number; count: number; pendingCount: number; closingBalance: number };
export type CalendarData = {
  range: { from: string; to: string };
  summary: {
    income: number;
    expense: number;
    net: number;
    transfer: number;
    count: number;
    openingBalance: number;
    closingBalance: number;
    biggestExpense: { id: string; name: string; amount: number; date: string } | null;
  };
  days: CalendarDay[];
  transactions: Transaction[];
  transactionsTruncated: boolean;
  schedules: CalendarSchedule[];
};

export type NoteKind = 'DAILY' | 'EXPENSE' | 'INCOME' | 'PLAN' | 'MONTHLY_NEEDS';
export const NOTE_KIND_LABEL: Record<NoteKind, string> = {
  DAILY: 'Harian',
  EXPENSE: 'Pengeluaran',
  INCOME: 'Pemasukan',
  PLAN: 'Rencana keuangan',
  MONTHLY_NEEDS: 'Kebutuhan bulanan',
};
export type Note = {
  id: string;
  title: string;
  content: string;
  kind: NoteKind;
  noteDate: string;
  tags: string[];
  attachmentCount: number;
  createdAt: string;
  updatedAt: string;
};

export type Insight =
  | { kind: 'category_up' | 'category_down'; category: string; current: number; previous: number; pct: number }
  | { kind: 'category_new'; category: string; current: number }
  | { kind: 'expense_total'; current: number; previous: number; pct: number }
  | { kind: 'projection'; projected: number; income: number }
  | { kind: 'top_category'; category: string; current: number; share: number };

export type NotificationPrefs = {
  budget: boolean;
  bills: boolean;
  installments: boolean;
  goals: boolean;
  dailyReminder: boolean;
  dailyReminderTime: string;
  monthlySummary: boolean;
};
