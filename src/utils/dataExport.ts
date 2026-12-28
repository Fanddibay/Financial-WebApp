/**
 * Data Export/Import utilities
 * Handles collection, encryption, and restoration of app data
 */

import { readPlans, validPlans, type Plan } from '@/services/planner'
import { encryptData, decryptData } from './encryption'
import {
  computeGoalPrincipal,
  computePocketBalances,
  checkBalance,
} from '@/services/transactionService'
import { getActivityEntries } from '@/services/investmentGoalService'
import { DEFAULT_POCKET_COLOR } from './pocketColors'
import { MAIN_POCKET_ID } from '@/services/pocketService'
import { commitStorage, keys, readList, withLedgerLock } from '@/services/storage'
import { isBookDate, localDate } from '@/utils/localDate'
import type { Transaction } from '@/types/transaction'
import type { Pocket } from '@/types/pocket'
import type { Goal, InvestmentActivityEntry } from '@/types/goal'
import type { Split } from '@/types/split'
import type { RecurringTransaction } from '@/types/recurring'

const BACKUP_VERSION = '2.0.0'
type Activity = Record<string, InvestmentActivityEntry[]>
export interface ExportData {
  version: string
  exportedAt: string
  exportType?: 'pocket' | 'goal'
  transactions: Transaction[]
  pockets: Pocket[]
  goals: Goal[]
  plans: Plan[]
  splits: Split[]
  recurring: RecurringTransaction[]
  activity: Activity
  profile: Record<string, unknown> | null
  theme: string | null
  language: string | null
}

export function collectAppData(): ExportData {
  const profile = JSON.parse(localStorage.getItem(keys.profile) ?? 'null')
  if (profile) delete profile.avatar
  return {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    transactions: readList(keys.transactions),
    pockets: readList(keys.pockets),
    goals: readList(keys.goals),
    plans: readPlans(),
    splits: readList(keys.splits),
    recurring: readList(keys.recurring),
    activity: JSON.parse(localStorage.getItem(keys.activity) ?? '{}'),
    profile,
    theme: localStorage.getItem(keys.theme),
    language: localStorage.getItem(keys.language),
  }
}

export async function exportData(passphrase: string): Promise<void> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Passphrase harus minimal 4 karakter')
  }

  // Collect all data
  const data = collectAppData()
  const jsonString = JSON.stringify(data)

  // Encrypt data
  const encrypted = await encryptData(jsonString, passphrase)

  // Create encrypted export object
  const exportPayload = {
    encrypted: true,
    version: BACKUP_VERSION,
    data: encrypted,
  }

  // Create and download file
  const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `financial-tracker-backup-${localDate()}.json`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export interface PocketExportPayload {
  version: string
  exportedAt: string
  exportType: 'pocket'
  exportedBy?: string
  pockets: unknown[]
  transactions: unknown[]
}

export interface GoalExportPayload {
  version: string
  exportedAt: string
  exportType: 'goal'
  activity: Activity
  exportedBy?: string
  goals: unknown[]
  transactions: unknown[]
}

/**
 * Exports a single pocket and its transactions as encrypted JSON.
 * Uses same encryption as global export. Safe for sharing.
 */
export async function exportPocketData(
  pocket: { name: string },
  transactions: unknown[],
  passphrase: string,
  exportedBy?: string,
): Promise<void> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Passphrase harus minimal 4 karakter')
  }

  const data: PocketExportPayload = {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    exportType: 'pocket',
    ...(exportedBy && { exportedBy }),
    pockets: [pocket],
    transactions,
  }
  const jsonString = JSON.stringify(data)
  const encrypted = await encryptData(jsonString, passphrase)
  const wrapper = { encrypted: true, version: BACKUP_VERSION, data: encrypted }

  const safeName = pocket.name.replace(/\s+/g, '-').replace(/[^\w-]/g, '')
  const filename = `fanplanner-pocket-${safeName || 'pocket'}.json`

  const blob = new Blob([JSON.stringify(wrapper, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * Exports a single goal and its related transactions as encrypted JSON.
 */
export async function exportGoalData(
  goal: Goal,
  transactions: unknown[],
  passphrase: string,
  exportedBy?: string,
): Promise<void> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Passphrase harus minimal 4 karakter')
  }

  const data: GoalExportPayload = {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    exportType: 'goal',
    ...(exportedBy && { exportedBy }),
    goals: [goal],
    activity: { [goal.id]: getActivityEntries(goal.id) },
    transactions,
  }
  const jsonString = JSON.stringify(data)
  const encrypted = await encryptData(jsonString, passphrase)
  const wrapper = { encrypted: true, version: BACKUP_VERSION, data: encrypted }

  const safeName = goal.name.replace(/\s+/g, '-').replace(/[^\w-]/g, '')
  const filename = `fanplanner-goal-${safeName || 'goal'}.json`

  const blob = new Blob([JSON.stringify(wrapper, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function requireValid(condition: unknown): asserts condition {
  if (!condition) throw new Error('Format atau relasi data cadangan tidak valid.')
}

function validId(id: unknown) {
  return typeof id === 'string' && id.length > 0 && !(id in Object.prototype)
}

function validateRows(rows: { id: string }[]) {
  requireValid(Array.isArray(rows))
  const seen = new Set<string>()
  for (const row of rows) {
    requireValid(validId(row?.id) && !seen.has(row.id))
    seen.add(row.id)
  }
}

async function decode(file: File, passphrase: string): Promise<ExportData> {
  requireValid(
    passphrase.length >= 4 && (file.type.includes('json') || file.name.endsWith('.json')),
  )
  const wrapper = JSON.parse(await file.text())
  requireValid(wrapper?.encrypted === true && typeof wrapper.data === 'string')
  const raw = JSON.parse(await decryptData(wrapper.data, passphrase))
  requireValid(
    raw && typeof raw.exportedAt === 'string' && ['1.0.0', BACKUP_VERSION].includes(raw.version),
  )
  requireValid(!raw.exportType || ['pocket', 'goal'].includes(raw.exportType))
  const data: ExportData = {
    pockets: [],
    goals: [],
    plans: [],
    splits: [],
    recurring: [],
    activity: {},
    ...raw,
  }
  for (const rows of [data.transactions, data.pockets, data.goals, data.splits, data.recurring])
    validateRows(rows)
  requireValid(validPlans(data.plans) && (!data.exportType || !data.plans.length))
  if (data.exportType === 'pocket')
    requireValid(
      data.pockets.length === 1 &&
        !data.goals.length &&
        !data.splits.length &&
        !data.recurring.length,
    )
  if (data.exportType === 'goal')
    requireValid(
      data.goals.length === 1 &&
        !data.pockets.length &&
        !data.splits.length &&
        !data.recurring.length,
    )
  for (const p of data.pockets)
    requireValid(
      typeof p.name === 'string' &&
        (p.type === 'main') === (p.id === MAIN_POCKET_ID) &&
        ['main', 'spending', 'saving', 'investment'].includes(p.type),
    )
  for (const g of data.goals)
    requireValid(
      typeof g.name === 'string' &&
        Number.isFinite(g.targetAmount) &&
        g.targetAmount > 0 &&
        (g.lastReturnCalculationDate == null || isBookDate(g.lastReturnCalculationDate)) &&
        (g.type !== 'investment' || Number.isFinite(Date.parse(g.createdAt))) &&
        (g.annualReturnPercentage == null || Number.isFinite(g.annualReturnPercentage)),
    )
  for (const row of data.transactions) {
    requireValid(
      ['income', 'expense', 'transfer'].includes(row.type) &&
        Number.isSafeInteger(row.amount) &&
        row.amount >= 0,
    )
    requireValid(
      typeof row.description === 'string' &&
        typeof row.category === 'string' &&
        typeof row.date === 'string' &&
        isBookDate(row.date.slice(0, 10)),
    )
    for (const id of [row.goalId, row.transferToGoalId, row.transferToPocketId, row.referenceId]) {
      if (id != null) requireValid(validId(id))
    }
    if (row.goalId)
      requireValid(row.type === 'income' || (row.type === 'transfer' && row.transferToPocketId))
    if (row.goalOnly != null)
      requireValid(
        row.goalOnly === true && row.type === 'transfer' && (row.goalId || row.transferToGoalId),
      )
    if (row.categoryId != null) requireValid(typeof row.categoryId === 'string')
    row.pocketId ??= MAIN_POCKET_ID
    row.createdAt ??= data.exportedAt
    row.updatedAt ??= row.createdAt
    requireValid(
      validId(row.pocketId) &&
        typeof row.createdAt === 'string' &&
        typeof row.updatedAt === 'string',
    )
    if (row.type === 'transfer') requireValid(!!row.transferToPocketId !== !!row.transferToGoalId)
    else requireValid(!row.transferToPocketId && !row.transferToGoalId)
  }
  for (const r of data.recurring) {
    requireValid(
      typeof r.name === 'string' &&
        isBookDate(r.start_date) &&
        (!r.last_generated_at || isBookDate(r.last_generated_at)) &&
        ['income', 'expense'].includes(r.type) &&
        ['daily', 'weekly', 'monthly', 'custom'].includes(r.frequency) &&
        Number.isSafeInteger(r.amount) &&
        r.amount > 0 &&
        typeof r.is_active === 'boolean',
    )
    if (r.frequency === 'custom')
      requireValid(
        Number.isSafeInteger(r.custom_interval_days) && Number(r.custom_interval_days) > 0,
      )
  }
  for (const s of data.splits) {
    requireValid(
      typeof s.place_name === 'string' &&
        typeof s.created_at === 'string' &&
        Array.isArray(s.participants) &&
        (s.mode == null || ['items', 'equal', 'custom'].includes(s.mode)) &&
        (s.tracking == null || typeof s.tracking === 'boolean') &&
        (s.discount == null || (Number.isSafeInteger(s.discount) && s.discount >= 0)) &&
        s.participants.every(
          (p) =>
            typeof p?.name === 'string' &&
            Number.isFinite(p.amount) &&
            (p.paid_at == null ||
              (!p.isMe &&
                p.amount > 0 &&
                typeof p.paid_at === 'string' &&
                Number.isFinite(Date.parse(p.paid_at)))),
        ) &&
        (!s.items ||
          (Array.isArray(s.items) &&
            s.items.every(
              (i) =>
                typeof i?.name === 'string' &&
                Number.isFinite(i.price) &&
                (i.shared == null || typeof i.shared === 'boolean'),
            ))),
    )
  }
  requireValid(data.activity && typeof data.activity === 'object' && !Array.isArray(data.activity))
  for (const [goalId, entries] of Object.entries(data.activity)) {
    requireValid(validId(goalId))
    validateRows(entries)
    for (const entry of entries)
      requireValid(
        entry.goalId === goalId && isBookDate(entry.date) && Number.isFinite(entry.amount),
      )
  }
  return data
}

function planImport(data: ExportData) {
  const current = collectAppData()
  const restore =
    !data.exportType &&
    !current.transactions.length &&
    !current.plans.length &&
    !current.splits.length &&
    !current.recurring.length &&
    !current.goals.length &&
    current.pockets.every((p) => p.id === MAIN_POCKET_ID)
  let duplicates = 0
  let missing = 0
  function merge<T extends { id: string }>(existing: T[], incoming: T[]) {
    const ids = new Set(existing.map((row) => row.id))
    const added = incoming.filter((row) => !ids.has(row.id))
    duplicates += incoming.length - added.length
    return { all: [...existing, ...added], count: added.length, added }
  }
  const pockets = merge(
    current.pockets,
    data.pockets.filter(
      (p) => p.id !== MAIN_POCKET_ID || !current.pockets.some((c) => c.id === p.id),
    ),
  )
  // A fresh install already has a generated Main Pocket. Recover the user's
  // original name, icon and creation time, never replacing a customized pocket.
  const savedMain = data.pockets.find((p) => p.id === MAIN_POCKET_ID)
  const main = current.pockets[0]
  if (
    restore &&
    savedMain &&
    main &&
    main.name === 'Main Pocket' &&
    main.icon === '💰' &&
    (!main.color || main.color === DEFAULT_POCKET_COLOR)
  ) {
    pockets.all[0] = savedMain
  }
  const goals = merge(current.goals, data.goals)
  const pocketIds = new Set([MAIN_POCKET_ID, ...pockets.all.map((p) => p.id)])
  const goalIds = new Set(goals.all.map((g) => g.id))
  const existingDates = new Set(
    current.transactions
      .filter((t) => t.referenceType === 'recurring')
      .map((t) => t.referenceId + '|' + t.date.slice(0, 10)),
  )
  const incoming = data.transactions.filter(
    (t) =>
      t.referenceType !== 'recurring' ||
      !existingDates.has(t.referenceId + '|' + t.date.slice(0, 10)),
  )
  duplicates += data.transactions.length - incoming.length
  const transactions = merge(current.transactions, incoming)
  // Two devices can create different IDs for the same monthly limit. Keep the local one.
  const limits = new Set(
    current.plans.filter((p) => p.kind === 'budget').map((p) => p.month + '|' + p.category),
  )
  const importedPlans = data.plans.filter(
    (p) => p.kind !== 'budget' || !limits.has(p.month + '|' + p.category),
  )
  duplicates += data.plans.length - importedPlans.length
  const plans = merge(current.plans, importedPlans)
  const splits = merge(current.splits, data.splits)
  const recurring = merge(current.recurring, data.recurring)
  const splitIds = new Set(splits.all.map((s) => s.id))
  const scheduleIds = new Set(recurring.all.map((r) => r.id))
  const txById = new Map(transactions.all.map((t) => [t.id, t]))

  for (const row of transactions.added) {
    if (
      (row.referenceType === 'split' && !splitIds.has(row.referenceId ?? '')) ||
      (row.referenceType === 'recurring' && !scheduleIds.has(row.referenceId ?? ''))
    ) {
      // Older backups contain the expense only. Keep it as an independent record.
      missing++
      delete row.referenceType
      delete row.referenceId
    }
    if (data.exportType === 'goal') {
      requireValid((row.goalId ?? row.transferToGoalId) === data.goals[0]!.id)
      row.pocketId = MAIN_POCKET_ID
      if (row.type === 'transfer') {
        // Preserve principal and withdrawals without affecting cash on another device.
        row.goalOnly = true
        if (row.transferToPocketId) row.transferToPocketId = MAIN_POCKET_ID
      }
      continue
    }
    if (data.exportType === 'pocket') {
      const pocket = data.pockets[0]!.id
      requireValid(row.pocketId === pocket || row.transferToPocketId === pocket)
      if (row.type === 'transfer') {
        row.type = row.transferToPocketId === pocket ? 'income' : 'expense'
        row.pocketId = pocket
        delete row.transferToPocketId
        delete row.transferToGoalId
        delete row.goalId
      }
      continue
    }
    if (!pocketIds.has(row.pocketId)) {
      missing++
      row.pocketId = MAIN_POCKET_ID
    }
    if (row.transferToPocketId && !pocketIds.has(row.transferToPocketId)) {
      missing++
      row.transferToPocketId = MAIN_POCKET_ID
    }
    if (row.goalId && !goalIds.has(row.goalId)) {
      missing++
      if (row.type === 'transfer') {
        row.pocketId = row.transferToPocketId!
        row.type = 'income'
        delete row.transferToPocketId
      }
      delete row.goalId
    }
    if (row.transferToGoalId && !goalIds.has(row.transferToGoalId)) {
      missing++
      delete row.transferToGoalId
      row.type = 'expense'
    }
  }
  for (const s of splits.added) {
    const tx = s.expense_id && txById.get(s.expense_id)
    requireValid(
      pocketIds.has(s.pocket_id) &&
        (!s.expense_id ||
          (tx &&
            tx.referenceId === s.id &&
            tx.referenceType === 'split' &&
            tx.type === 'expense' &&
            tx.amount === s.my_portion &&
            tx.pocketId === s.pocket_id)),
    )
  }
  for (const r of recurring.added) requireValid(pocketIds.has(r.pocket_id))
  if (!restore) {
    // Merging a partial history cannot silently overdraw a locally funded account.
    for (const compute of [computePocketBalances, computeGoalPrincipal]) {
      const before = compute(current.transactions)
      const after = compute(transactions.all)
      const localIds = new Set(
        (compute === computePocketBalances ? current.pockets : current.goals).map((row) => row.id),
      )
      for (const id of Object.keys(after)) {
        if (!(id in before) && !localIds.has(id) && id !== MAIN_POCKET_ID) delete after[id]
      }
      try {
        checkBalance(before, after, 'IMPORT')
      } catch {
        throw new Error(
          'Penggabungan membuat saldo lokal negatif. Periksa riwayat dan ID yang sama.',
        )
      }
    }
  }
  const activity = current.activity
  for (const [id, entries] of Object.entries(data.activity)) {
    requireValid(goalIds.has(id))
    const stored = activity[id] ?? []
    const dates = new Set(stored.map((e) => e.date))
    const added = entries.filter((e) => !dates.has(e.date))
    duplicates += entries.length - added.length
    activity[id] = merge(stored, added).all
  }
  const writes: Record<string, string> = {
    [keys.pockets]: JSON.stringify(pockets.all),
    [keys.goals]: JSON.stringify(goals.all),
    [keys.transactions]: JSON.stringify(transactions.all),
    ...(plans.count ? { [keys.plans]: JSON.stringify(plans.all) } : {}),
    [keys.splits]: JSON.stringify(splits.all),
    [keys.recurring]: JSON.stringify(recurring.all),
    [keys.activity]: JSON.stringify(activity),
  }
  if (restore) {
    if (!current.profile && data.profile && typeof data.profile.name === 'string') {
      const {
        name,
        phone,
        showBalance,
        notificationFrequency,
        notificationTime,
        notificationCustomDays,
        notificationsEnabled,
      } = data.profile
      writes[keys.profile] = JSON.stringify({
        name,
        phone: typeof phone === 'string' ? phone : '',
        showBalance: showBalance === true,
        notificationFrequency,
        notificationTime,
        notificationCustomDays,
        notificationsEnabled,
      })
    }
    if (!current.profile && (data.theme === 'dark' || data.theme === 'light'))
      writes[keys.theme] = data.theme
    if (!current.profile && (data.language === 'id' || data.language === 'en'))
      writes[keys.language] = data.language
  }
  return {
    writes,
    summary: {
      mode: restore ? 'restore' : 'merge',
      transactionCount: transactions.count,
      pocketCount: pockets.count,
      goalCount: goals.count,
      planCount: plans.count,
      splitCount: splits.count,
      recurringCount: recurring.count,
      duplicates,
      missing,
    },
  }
}

export type ImportResult = ReturnType<typeof planImport>['summary']

export async function previewImport(file: File, passphrase: string) {
  const data = await decode(file, passphrase)
  const snapshot = Object.values(keys).map((key) => localStorage.getItem(key))
  const { writes, summary } = planImport(data)
  return {
    summary,
    apply: () =>
      withLedgerLock(() => {
        if (Object.values(keys).some((key, i) => localStorage.getItem(key) !== snapshot[i])) {
          throw new Error('Data lokal berubah. Tinjau ulang cadangan sebelum melanjutkan.')
        }
        commitStorage(writes)
        return summary
      }),
  }
}

export async function importData(file: File, passphrase: string) {
  return (await previewImport(file, passphrase)).apply()
}
