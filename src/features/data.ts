import { useApi } from '@/lib/auth';
import { ALL_FINANCE_KEYS, invalidate, qs, useQuery } from '@/lib/query';
import type { Account, AppNotification, Category, CategoryType, Debt, Note, NoteKind, Recurring, SavingsGoal } from '@/lib/types';
import type { SelectOption } from '@/components';
import { ACCOUNT_TYPE_ICON, iconByName } from '@/lib/icons';
import { formatRupiah } from '@shared/money';

export function useAccounts(includeArchived = false) {
  const api = useApi();
  const key = `accounts${qs({ includeArchived: includeArchived || undefined })}`;
  return useQuery(key, () => api<{ items: Account[]; totalBalance: number }>(`/accounts${qs({ includeArchived: includeArchived || undefined })}`));
}

export function useCategories(params: { type?: CategoryType; from?: string; to?: string } = {}) {
  const api = useApi();
  const q = qs(params);
  return useQuery(`categories${q}`, () => api<{ items: Category[]; period: { from: string; to: string } }>(`/categories${q}`));
}

/** Setelah data keuangan berubah, semua ringkasan/daftar ikut diperbarui. */
export function refreshFinance() {
  invalidate(ALL_FINANCE_KEYS);
}

export function accountOptions(accounts: Account[] | undefined, exclude?: string): SelectOption<string>[] {
  return (accounts ?? [])
    .filter((a) => !a.isArchived && a.id !== exclude)
    .map((a) => ({ value: a.id, label: a.name, description: formatRupiah(a.balance), icon: iconByName(a.icon || ACCOUNT_TYPE_ICON[a.type]), color: a.color }));
}

export function categoryOptions(categories: Category[] | undefined, type: CategoryType): SelectOption<string>[] {
  return (categories ?? [])
    .filter((c) => c.type === type)
    .map((c) => ({ value: c.id, label: c.name, icon: iconByName(c.icon), color: c.color }));
}

export function useNotifications() {
  const api = useApi();
  return useQuery('notifications', () => api<{ unreadCount: number; items: AppNotification[] }>('/notifications'));
}

export function useSavings() {
  const api = useApi();
  return useQuery('savings', () =>
    api<{ totalCollected: number; totalTarget: number; activeCount: number; achievedCount: number; items: SavingsGoal[] }>('/savings'),
  );
}

export function useDebts() {
  const api = useApi();
  return useQuery('debts', () =>
    api<{ summary: { payableRemaining: number; receivableRemaining: number; overdueCount: number; activeCount: number }; items: Debt[] }>('/debts'),
  );
}

export function useRecurring() {
  const api = useApi();
  return useQuery('recurring', () =>
    api<{ summary: { activeCount: number; unpaidCount: number; monthlyIncome: number; monthlyExpense: number }; items: Recurring[] }>('/recurring'),
  );
}

export function useNotes(params: { search?: string; kind?: NoteKind; tag?: string } = {}) {
  const api = useApi();
  const q = qs(params);
  return useQuery(`notes${q}`, () => api<{ items: Note[]; tags: string[] }>(`/notes${q}`));
}
