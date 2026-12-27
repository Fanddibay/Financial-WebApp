import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import type {
  Transaction,
  TransactionFormData,
  TransactionFilters,
  TransactionSummary,
} from '@/types/transaction'
import { transactionService, computePocketBalances } from '@/services/transactionService'
import { categoryLabel } from '@/utils/categories'
import i18n from '@/i18n'

export const useTransactionStore = defineStore('transaction', () => {
  const saved = shallowRef<Transaction[]>([])
  const transactions = computed(() => {
    const locale = i18n.global.locale.value
    return saved.value.map((t) => {
      const category = categoryLabel(t.categoryId ?? t.category, locale)
      return category === t.category ? t : { ...t, category }
    })
  })
  const loading = ref(false)
  const error = ref<string | null>(null)

  const pocketBalances = computed(() => computePocketBalances(transactions.value))

  // Summary excludes transfers (income/expense only)
  const summary = computed<TransactionSummary>(() => {
    const income = transactions.value.filter((t) => t.type === 'income')
    const expenses = transactions.value.filter((t) => t.type === 'expense')

    return {
      totalIncome: income.reduce((sum, t) => sum + t.amount, 0),
      totalExpenses: expenses.reduce((sum, t) => sum + t.amount, 0),
      balance:
        income.reduce((sum, t) => sum + t.amount, 0) -
        expenses.reduce((sum, t) => sum + t.amount, 0),
      incomeCount: income.length,
      expenseCount: expenses.length,
    }
  })

  const categories = computed(() => {
    const cats = new Set<string>()
    transactions.value.forEach((t) => {
      if (t.type !== 'transfer' && t.category) cats.add(t.category)
    })
    return Array.from(cats).sort()
  })

  // Fetch all transactions
  async function fetchTransactions() {
    loading.value = true
    error.value = null
    try {
      saved.value = await transactionService.getAll()
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Gagal mengambil data transaksi'
      console.error('Error fetching transactions:', err)
    } finally {
      loading.value = false
    }
  }

  async function mutate<T>(write: () => Promise<T>) {
    loading.value = true
    error.value = null
    try {
      const result = await write()
      saved.value = await transactionService.getAll()
      window.dispatchEvent(new CustomEvent('check-transaction-notification'))
      return result
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Gagal menyimpan transaksi'
      throw err
    } finally {
      loading.value = false
    }
  }

  const createTransaction = (data: TransactionFormData) =>
    mutate(() => transactionService.create(data))
  const createBatch = (items: TransactionFormData[], options?: { checkDuplicates: boolean }) =>
    mutate(() => transactionService.createBatch(items, options))
  const createTransfer = (from: string, to: string, amount: number) =>
    mutate(() => transactionService.createTransfer(from, to, amount))
  const createTransferToGoal = (from: string, to: string, amount: number) =>
    mutate(() => transactionService.createTransferToGoal(from, to, amount))
  const createWithdrawalFromGoal = (from: string, to: string, amount: number) =>
    mutate(() => transactionService.createWithdrawalFromGoal(from, to, amount))
  const updateTransaction = (id: string, data: Partial<TransactionFormData>, expectedUpdatedAt?: string) =>
    mutate(() => transactionService.update(id, data, expectedUpdatedAt))
  const deleteTransaction = (id: string) => mutate(() => transactionService.delete(id))
  const deleteByPocketId = (id: string) => mutate(() => transactionService.deleteByPocketId(id))

  // Get transactions by filters
  async function fetchFilteredTransactions(filters: TransactionFilters) {
    loading.value = true
    error.value = null
    try {
      return await transactionService.getByFilters(filters)
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Gagal mengambil transaksi yang difilter'
      console.error('Error fetching filtered transactions:', err)
      return []
    } finally {
      loading.value = false
    }
  }

  // Get transaction by ID
  function getTransactionById(id: string): Transaction | undefined {
    return transactions.value.find((t) => t.id === id)
  }

  return {
    transactions,
    loading,
    error,
    summary,
    categories,
    pocketBalances,
    fetchTransactions,
    createTransaction,
    createBatch,
    createTransfer,
    createTransferToGoal,
    createWithdrawalFromGoal,
    updateTransaction,
    deleteTransaction,
    deleteByPocketId,
    fetchFilteredTransactions,
    getTransactionById,
  }
})
