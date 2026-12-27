import { categoryId } from '@/utils/categories'
import type { Transaction, TransactionFormData, TransactionFilters } from '@/types/transaction'
import type { Pocket } from '@/types/pocket'
import type { Goal } from '@/types/goal'
import type { Split } from '@/types/split'
import type { RecurringTransaction } from '@/types/recurring'
import { isBookDate, localDate } from '@/utils/localDate'
import { MAIN_POCKET_ID } from './pocketService'
import { commitStorage, keys, newId, readList, withLedgerLock } from './storage'

export const DESC_PREFIX_TRANSFER_FROM_DELETED = '__transfer_from_deleted__:'
export const DESC_PREFIX_TRANSFER_REVERTED_DELETED = '__transfer_reverted_deleted__:'

export function computeGoalPrincipal(list: Transaction[]) {
  const balances: Record<string, number> = Object.create(null)
  for (const t of list) {
    const id = t.transferToGoalId || t.goalId
    if (!id) continue
    const amount = t.type === 'transfer' && t.transferToPocketId ? -t.amount : t.amount
    balances[id] = (balances[id] ?? 0) + amount
  }
  return balances
}

export function readTransactions(): Transaction[] {
  return readList<Transaction>(keys.transactions)
}

type Entry = TransactionFormData & Pick<Transaction, 'transferToGoalId' | 'transferToPocketId'>

function validateEntry(t: Entry) {
  if (!['income', 'expense', 'transfer'].includes(t.type))
    throw new Error('Jenis transaksi tidak valid.')
  if (
    !Number.isSafeInteger(t.amount) ||
    t.amount < 0 ||
    (!t.amount && t.referenceType !== 'split')
  ) {
    throw new Error('Nominal harus berupa rupiah positif.')
  }
  if (!isBookDate(t.date) || t.date > localDate()) throw new Error('Tanggal transaksi tidak valid.')
  if (t.goalId && t.type === 'expense')
    throw new Error('Goals can only receive income transactions')
  const pockets = readList<Pocket>(keys.pockets)
  for (const id of [t.pocketId, t.transferToPocketId]) {
    if (id && id !== MAIN_POCKET_ID && !pockets.some((p) => p.id === id))
      throw new Error('Kantong tidak ditemukan.')
  }
  if (!t.pocketId) throw new Error('Pilih kantong.')
  const goal = t.goalId || t.transferToGoalId
  if (goal && !readList<Goal>(keys.goals).some((g) => g.id === goal && !g.archivedAt)) {
    throw new Error('Target tidak aktif.')
  }
  if (
    t.type === 'transfer' &&
    ((!t.transferToGoalId && !t.transferToPocketId) ||
      (!t.goalId && t.pocketId === t.transferToPocketId))
  )
    throw new Error('Tujuan transfer tidak valid.')
}

export function newEntry(data: Entry): Transaction {
  validateEntry(data)
  const now = new Date().toISOString()
  return {
    ...data,
    categoryId: categoryId(data.category),
    id: newId(),
    createdAt: now,
    updatedAt: now,
  }
}

// Existing deficits are left intact. Only reject changes that deepen a deficit.
export function checkBalance(
  before: Record<string, number>,
  after: Record<string, number>,
  kind: string,
) {
  for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const previous = before[id] ?? 0
    const next = after[id] ?? 0
    if (!Number.isSafeInteger(next)) throw new Error('Saldo tidak valid.')
    if (next < Math.min(0, previous)) {
      throw Object.assign(new Error('INSUFFICIENT_' + kind + '_BALANCE'), {
        currentBalance: previous,
        amount: previous - next,
      })
    }
  }
}

/** All writers read the current ledger inside the same origin-wide lock. */
export function changeLedger<T>(
  change: (rows: Transaction[], related: Record<string, string>) => T,
  postedSplit?: Split,
) {
  return withLedgerLock(() => {
    const before = readTransactions()
    const rows = before.slice()
    const related: Record<string, string> = {}
    const result = change(rows, related)
    const after = computePocketBalances(rows)
    if (postedSplit) {
      // Only the personal expense being committed with its bill may overdraw a pocket.
      // A reference on an ordinary transaction cannot opt into this exception.
      const charge = rows.find((row) => row.id === postedSplit.expense_id)
      if (
        !related[keys.splits] ||
        !charge ||
        charge.referenceType !== 'split' ||
        charge.referenceId !== postedSplit.id ||
        charge.type !== 'expense' ||
        charge.pocketId !== postedSplit.pocket_id ||
        charge.amount !== postedSplit.my_portion
      ) {
        throw new Error('Transaksi patungan tidak sesuai.')
      }
      const net = after[charge.pocketId]
      if (net === undefined || !Number.isSafeInteger(net)) throw new Error('Saldo tidak valid.')
      // Exclude this one charge from validation only. The saved ledger keeps the
      // full expense so future credits offset the deficit exactly once.
      after[charge.pocketId] = net + charge.amount
    }
    checkBalance(computePocketBalances(before), after, 'POCKET')
    checkBalance(computeGoalPrincipal(before), computeGoalPrincipal(rows), 'GOAL')
    commitStorage({ ...related, [keys.transactions]: JSON.stringify(rows) })
    return result
  })
}

function transfer(data: Omit<Entry, 'date' | 'type' | 'category'>) {
  return changeLedger((rows) => {
    const tx = newEntry({ ...data, type: 'transfer', category: '', date: localDate() })
    rows.push(tx)
    return tx
  })
}

export class DuplicateEntryError extends Error {
  constructor(readonly entry: TransactionFormData) {
    super('DUPLICATE_ENTRY')
  }
}

function entryKey(row: TransactionFormData) {
  return JSON.stringify([
    row.type, row.date, row.pocketId, row.goalId, row.amount,
    row.description.trim().toLowerCase().replace(/\s+/g, ' '),
    categoryId(row.category) ?? row.category.trim().toLowerCase(),
  ])
}

// Check both this batch and the latest storage snapshot while holding the ledger lock.
function checkDuplicates(rows: Transaction[], items: TransactionFormData[]) {
  const byKey = new Map<string, TransactionFormData>()
  const dates = new Set(items.map(item => item.date))
  for (const item of items) {
    const key = entryKey(item)
    if (byKey.has(key)) throw new DuplicateEntryError(item)
    byKey.set(key, item)
  }
  for (const row of rows) {
    if (!dates.has(row.date) || row.type === 'transfer') continue
    const match = byKey.get(entryKey(row))
    if (match) throw new DuplicateEntryError(match)
  }
}

export const transactionService = {
  async getAll() {
    return readTransactions()
  },
  async getById(id: string) {
    return readTransactions().find((t) => t.id === id) ?? null
  },

  async migratePocketIds(mainPocketId: string) {
    return withLedgerLock(() => {
      const rows = readTransactions()
      if (rows.some((t) => !t.pocketId)) {
        const migrated = rows.map((t) => (t.pocketId ? t : { ...t, pocketId: mainPocketId }))
        commitStorage({ [keys.transactions]: JSON.stringify(migrated) })
      }
    })
  },

  createBatch(items: TransactionFormData[], options?: { checkDuplicates: boolean }) {
    return changeLedger((rows) => {
      const entries = items.map((data) => {
        if (data.type === 'transfer') throw new Error('Gunakan alur transfer.')
        const {
          type,
          amount,
          description,
          category,
          date,
          pocketId,
          goalId,
          referenceId,
          referenceType,
        } = data
        return newEntry({
          type,
          amount,
          description,
          category,
          date,
          pocketId,
          goalId,
          referenceId,
          referenceType,
        })
      })
      if (options?.checkDuplicates) checkDuplicates(rows, entries)
      rows.push(...entries)
      return entries
    })
  },
  async create(data: TransactionFormData) {
    return (await this.createBatch([data]))[0]!
  },

  createTransfer(pocketId: string, transferToPocketId: string, amount: number) {
    return transfer({ pocketId, transferToPocketId, amount, description: 'Transfer to pocket' })
  },
  createTransferToGoal(pocketId: string, transferToGoalId: string, amount: number) {
    return transfer({ pocketId, transferToGoalId, amount, description: 'Allocation to goal' })
  },
  createWithdrawalFromGoal(goalId: string, pocketId: string, amount: number) {
    return transfer({
      pocketId,
      goalId,
      transferToPocketId: pocketId,
      amount,
      description: 'Withdrawal from goal',
    })
  },

  update(id: string, data: Partial<TransactionFormData>, expectedUpdatedAt?: string) {
    return changeLedger((rows) => {
      const index = rows.findIndex((t) => t.id === id)
      const old = rows[index]
      if (!old) throw new Error('Transaksi tidak ditemukan.')
      if (expectedUpdatedAt !== undefined && old.updatedAt !== expectedUpdatedAt)
        throw new Error('STALE_ENTRY')
      if (old.type === 'transfer' || data.type === 'transfer')
        throw new Error('Transfer tidak dapat diedit.')
      const updated = {
        ...old,
        ...data,
        id,
        goalId: old.goalId,
        referenceType: old.referenceType,
        referenceId: old.referenceId,
        updatedAt: new Date().toISOString(),
      }
      updated.categoryId = categoryId(updated.category)
      validateEntry(updated)
      if (
        old.referenceType === 'split' &&
        (old.amount !== updated.amount ||
          old.pocketId !== updated.pocketId ||
          updated.type !== 'expense')
      ) {
        throw new Error('Edit nominal atau kantong melalui riwayat patungan.')
      }
      rows[index] = updated
      return updated
    })
  },

  delete(id: string) {
    return changeLedger((rows, related) => {
      const index = rows.findIndex((t) => t.id === id)
      const item = rows[index]
      if (!item) return
      const goalId = item.goalId ?? item.transferToGoalId
      if (goalId && readList<Goal>(keys.goals).some((g) => g.id === goalId && g.archivedAt)) {
        throw new Error('Riwayat target yang diarsipkan tidak dapat dihapus.')
      }
      if (item.referenceType === 'split') {
        const splits = readList<Split>(keys.splits)
        related[keys.splits] = JSON.stringify(
          splits.filter((s) => s.expense_id !== id || s.id !== item.referenceId),
        )
      }
      rows.splice(index, 1)
    })
  },

  deleteByPocketId(id: string) {
    return changeLedger((rows, related) => {
      const pockets = readList<Pocket>(keys.pockets)
      const pocket = pockets.find((p) => p.id === id)
      if (!pocket || id === MAIN_POCKET_ID || pocket.type === 'main')
        throw new Error('Kantong tidak dapat dihapus.')
      if (
        readList<RecurringTransaction>(keys.recurring).some((r) => r.pocket_id === id) ||
        readList<Split>(keys.splits).some((s) => s.pocket_id === id) ||
        rows.some((t) => t.pocketId === id && (t.goalId || t.transferToGoalId))
      ) {
        throw new Error('Kantong masih terkait dengan target, patungan, atau jadwal rutin.')
      }
      for (let i = rows.length - 1; i >= 0; i--) {
        const t = rows[i]!
        if (t.pocketId !== id && t.transferToPocketId !== id) continue
        if (t.type !== 'transfer' || !t.transferToPocketId) {
          rows.splice(i, 1)
          continue
        }
        const outgoing = t.pocketId === id
        rows[i] = {
          ...t,
          type: outgoing ? 'income' : 'expense',
          description:
            (outgoing ? DESC_PREFIX_TRANSFER_FROM_DELETED : DESC_PREFIX_TRANSFER_REVERTED_DELETED) +
            pocket.name,
          pocketId: outgoing ? t.transferToPocketId : t.pocketId,
          transferToPocketId: undefined,
        }
      }
      related[keys.pockets] = JSON.stringify(pockets.filter((p) => p.id !== id))
    })
  },

  async getByFilters(filters: TransactionFilters) {
    return readTransactions().filter(
      (t) =>
        (!filters.type || t.type === filters.type) &&
        (!filters.category || t.category === filters.category) &&
        (!filters.startDate || t.date >= filters.startDate) &&
        (!filters.endDate || t.date <= filters.endDate) &&
        (!filters.pocketId ||
          t.pocketId === filters.pocketId ||
          t.transferToPocketId === filters.pocketId),
    )
  },
}

export type ITransactionService = typeof transactionService
export function computePocketBalances(transactions: Transaction[]): Record<string, number> {
  const bal: Record<string, number> = Object.create(null)
  for (const t of transactions) {
    if (t.goalOnly) continue
    if (t.type === 'income') {
      if (!t.goalId) bal[t.pocketId] = (bal[t.pocketId] ?? 0) + t.amount
    } else if (t.type === 'expense') {
      bal[t.pocketId] = (bal[t.pocketId] ?? 0) - t.amount
    } else if (t.type === 'transfer') {
      if (t.goalId && t.transferToPocketId) {
        bal[t.transferToPocketId] = (bal[t.transferToPocketId] ?? 0) + t.amount
      } else if (t.transferToGoalId) {
        bal[t.pocketId] = (bal[t.pocketId] ?? 0) - t.amount
      } else if (t.transferToPocketId) {
        bal[t.pocketId] = (bal[t.pocketId] ?? 0) - t.amount
        bal[t.transferToPocketId] = (bal[t.transferToPocketId] ?? 0) + t.amount
      }
    }
  }
  return bal
}
