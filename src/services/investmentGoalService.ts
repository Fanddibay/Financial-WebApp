import { localDate } from '@/utils/localDate'
import type { Goal, InvestmentActivityEntry } from '@/types/goal'

const ACTIVITY_STORAGE_KEY = 'financial_tracker_goal_investment_activity'

function generateId(): string {
  return `inv-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

function getActivityMap(): Record<string, InvestmentActivityEntry[]> {
  const raw = JSON.parse(localStorage.getItem(ACTIVITY_STORAGE_KEY) ?? '{}')
  if (
    !raw ||
    Array.isArray(raw) ||
    typeof raw !== 'object' ||
    Object.values(raw).some((v) => !Array.isArray(v))
  ) {
    throw new Error('Data simulasi tidak valid. Data asli dipertahankan.')
  }
  return raw
}

function saveActivityMap(map: Record<string, InvestmentActivityEntry[]>): void {
  localStorage.setItem(ACTIVITY_STORAGE_KEY, JSON.stringify(map))
}

export function getActivityEntries(goalId: string): InvestmentActivityEntry[] {
  const map = getActivityMap()
  return (map[goalId] ?? []).sort((a, b) => b.date.localeCompare(a.date))
}

export function appendActivityEntry(
  goalId: string,
  date: string,
  amount: number,
  label: string,
): void {
  const map = getActivityMap()
  const list = map[goalId] ?? []
  if (list.some((a) => a.date === date)) return
  list.push({
    id: generateId(),
    goalId,
    date,
    amount,
    label,
  })
  map[goalId] = list
  saveActivityMap(map)
}

export function deleteActivityForGoal(goalId: string): void {
  const map = getActivityMap()
  delete map[goalId]
  saveActivityMap(map)
}

type TimelineEvent =
  | { type: 'deposit'; date: string; amount: number }
  | { type: 'withdrawal'; date: string; amount: number }
  | { type: 'daily_return'; date: string; amount: number }

/**
 * Derive principal and simulated return by processing timeline in chronological order.
 * Withdrawals reduce principal first, then simulated.
 */
export function computeInvestmentState(
  goalId: string,
  transactions: Array<{
    type: string
    amount: number
    date: string
    goalId?: string
    transferToGoalId?: string
    transferToPocketId?: string
  }>,
  activityEntries: InvestmentActivityEntry[],
): { principal: number; simulatedReturn: number } {
  const events: TimelineEvent[] = []

  for (const tx of transactions) {
    if (tx.goalId === goalId && tx.type === 'income') {
      events.push({ type: 'deposit', date: tx.date.slice(0, 10), amount: tx.amount })
    }
    if (tx.transferToGoalId === goalId && tx.type === 'transfer') {
      events.push({ type: 'deposit', date: tx.date.slice(0, 10), amount: tx.amount })
    }
    if (tx.goalId === goalId && tx.transferToPocketId && tx.type === 'transfer') {
      events.push({ type: 'withdrawal', date: tx.date.slice(0, 10), amount: tx.amount })
    }
  }

  for (const a of activityEntries) {
    events.push({ type: 'daily_return', date: a.date, amount: a.amount })
  }

  events.sort((a, b) => a.date.localeCompare(b.date))

  let principal = 0
  let simulatedReturn = 0

  for (const e of events) {
    if (e.type === 'deposit') {
      principal += e.amount
    } else if (e.type === 'daily_return') {
      simulatedReturn += e.amount
    } else {
      const w = e.amount
      const fromPrincipal = Math.min(w, principal)
      const fromSimulated = w - fromPrincipal
      principal -= fromPrincipal
      simulatedReturn = Math.max(0, simulatedReturn - fromSimulated)
    }
  }

  return { principal, simulatedReturn }
}

/** Daily Return Rate = (Annual Return %) / 365 */
export function getDailyRate(annualPercent: number): number {
  return annualPercent / 100 / 365
}

/**
 * Run daily simulation from day after lastReturnCalculationDate through today.
 * Uses transactions and existing activities to get state at last date, then runs forward.
 */
export function runDailySimulation(
  goal: Goal,
  goalTransactions: Array<{
    type: string
    amount: number
    date: string
    goalId?: string
    transferToGoalId?: string
    transferToPocketId?: string
  }>,
  getActivityEntriesFn: (goalId: string) => InvestmentActivityEntry[],
  appendActivityFn: (goalId: string, date: string, amount: number, label: string) => void,
  updateGoalLastDateFn: (goalId: string, date: string) => void,
): number {
  if (goal.type !== 'investment' || goal.annualReturnPercentage == null) {
    return 0
  }
  const rate = getDailyRate(goal.annualReturnPercentage)
  if (rate <= 0) return 0

  const today = localDate()
  const last = goal.lastReturnCalculationDate ?? localDate(new Date(goal.createdAt))

  if (last >= today || !Number.isFinite(rate)) return 0
  const existing = getActivityEntriesFn(goal.id)
  const posted = new Set(existing.map((a) => a.date))
  const changes = new Map<string, number>()
  function add(date: string, amount: number) {
    changes.set(date, (changes.get(date) ?? 0) + amount)
  }
  for (const tx of goalTransactions) {
    const date = tx.date.slice(0, 10)
    if (tx.transferToGoalId === goal.id || (tx.goalId === goal.id && tx.type === 'income'))
      add(date, tx.amount)
    else if (tx.goalId === goal.id && tx.transferToPocketId) add(date, -tx.amount)
  }
  for (const entry of existing) add(entry.date, entry.amount)
  let balance = 0
  for (const [date, amount] of changes) if (date <= last) balance += amount
  let totalAdded = 0
  const current = new Date(last)
  if (!Number.isFinite(current.getTime())) throw new Error('Tanggal simulasi tidak valid.')
  while (current < new Date(today)) {
    current.setUTCDate(current.getUTCDate() + 1)
    const date = current.toISOString().slice(0, 10)
    balance += changes.get(date) ?? 0
    if (posted.has(date)) continue
    const growth = Math.round(balance * rate)
    if (growth > 0 && Number.isSafeInteger(growth)) {
      appendActivityFn(goal.id, date, growth, 'Daily Investment Return')
      balance += growth
      totalAdded += growth
    }
  }
  // Commit the cursor once, only after saving all the days. A retry will
  // reuse already persisted dates if a write failed on the previous run.
  updateGoalLastDateFn(goal.id, today)
  return totalAdded
}
