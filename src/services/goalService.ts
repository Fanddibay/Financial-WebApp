import { changeLedger, computeGoalPrincipal, newEntry } from './transactionService'
import { MAIN_POCKET_ID } from './pocketService'
import { keys, readList } from './storage'
import { localDate } from '@/utils/localDate'
import type { Goal, CreateGoalData } from '@/types/goal'
import { DEFAULT_POCKET_COLOR } from '@/utils/pocketColors'

const STORAGE_KEY = 'financial_tracker_goals'

function generateId(): string {
  return `goal-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

function ensureColor(g: Goal): Goal {
  if (g.color) return g
  return { ...g, color: DEFAULT_POCKET_COLOR }
}

function getGoals(): Goal[] {
  return readList<Goal>(STORAGE_KEY).map(ensureColor)
}

function saveGoals(goals: Goal[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(goals))
}

export function getAllGoals(): Goal[] {
  return getGoals().filter((g) => !g.archivedAt)
}

export function getGoalById(id: string): Goal | null {
  return getAllGoals().find((g) => g.id === id) ?? null
}

export function createGoal(data: CreateGoalData): Goal {
  const goals = getGoals()
  const now = new Date().toISOString()
  const today = localDate()
  const goal: Goal = {
    id: generateId(),
    name: data.name.trim() || 'Unnamed Goal',
    icon: data.icon || '🎯',
    targetAmount: data.targetAmount,
    durationMonths: data.durationMonths,
    currentBalance: 0,
    createdAt: now,
    color: data.color ?? DEFAULT_POCKET_COLOR,
    type: data.type ?? 'saving',
    annualReturnPercentage: data.annualReturnPercentage,
    lastReturnCalculationDate: data.type === 'investment' ? today : undefined,
  }
  goals.push(goal)
  saveGoals(goals)
  return goal
}

export function updateGoal(
  id: string,
  data: Partial<
    Pick<
      Goal,
      'name' | 'icon' | 'targetAmount' | 'durationMonths' | 'color' | 'lastReturnCalculationDate'
    >
  >,
): Goal {
  const goals = getGoals()
  const idx = goals.findIndex((g) => g.id === id)
  if (idx === -1) throw new Error(`Goal ${id} not found`)
  const current = goals[idx]!
  const updated: Goal = {
    ...current,
    ...(data.name !== undefined && { name: data.name.trim() || current.name }),
    ...(data.icon !== undefined && { icon: data.icon || current.icon }),
    ...(data.targetAmount !== undefined && { targetAmount: data.targetAmount }),
    ...(data.durationMonths !== undefined && { durationMonths: data.durationMonths }),
    ...(data.color !== undefined && { color: data.color || DEFAULT_POCKET_COLOR }),
    ...(data.lastReturnCalculationDate !== undefined && {
      lastReturnCalculationDate: data.lastReturnCalculationDate,
    }),
  }
  goals[idx] = updated
  saveGoals(goals)
  return updated
}

// Preserve history and cash. Simulated investment returns are not spendable money.
export function deleteGoal(id: string) {
  return changeLedger((rows, related) => {
    const goals = getGoals()
    const goal = goals.find((g) => g.id === id && !g.archivedAt)
    if (!goal) throw new Error('Target tidak ditemukan.')
    const amount = computeGoalPrincipal(rows)[id] ?? 0
    if (amount < 0) throw new Error('Periksa saldo target sebelum mengarsipkan.')
    if (amount > 0) {
      rows.push(
        newEntry({
          type: 'transfer',
          date: localDate(),
          amount,
          goalId: id,
          category: '',
          description: goal.name,
          pocketId: MAIN_POCKET_ID,
          transferToPocketId: MAIN_POCKET_ID,
        }),
      )
    }
    goal.archivedAt = new Date().toISOString()
    related[keys.goals] = JSON.stringify(goals)
  })
}
