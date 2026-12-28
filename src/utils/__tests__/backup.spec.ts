// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { collectAppData, importData, previewImport } from '../dataExport'
import { encryptData } from '../encryption'
import { keys } from '@/services/storage'
import { ensureMainPocket, MAIN_POCKET_ID } from '@/services/pocketService'
import { transactionService as tx } from '@/services/transactionService'
import { recurringService } from '@/services/recurringService'
import { splitService } from '@/services/splitService'
import { createGoal } from '@/services/goalService'
import { appendActivityEntry } from '@/services/investmentGoalService'

const pass = 'backup-test'
async function encrypt(data: unknown) {
  const body = await encryptData(JSON.stringify(data), pass)
  return new File([JSON.stringify({ encrypted: true, data: body })], 'backup.json')
}

beforeEach(() => {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
    clear: () => data.clear(),
  })
  ensureMainPocket()
})

describe('backup compatibility', () => {
  it('restores planning records, skips duplicate limits and rejects an overpaid debt', async () => {
    const budget = { id: 'b1', kind: 'budget', category: 'food', month: '2026-12', amount: 100 }
    const debt = {
      id: 'd1',
      kind: 'debt',
      direction: 'expense',
      name: 'Ana',
      note: '',
      date: '2026-12-02',
      amount: 100,
      payments: [{ id: 'p', date: '2026-11-20', amount: 25 }],
    }
    const event = {
      id: 'e1',
      kind: 'event',
      direction: 'income',
      name: 'Bonus',
      date: '2026-12-02',
      amount: 50,
      done: false,
    }
    const backup = { ...collectAppData(), plans: [budget, debt, event] }
    const file = await encrypt(backup)
    expect((await importData(file, pass)).planCount).toBe(3)
    expect(collectAppData().plans).toEqual(backup.plans)
    const changed = await encrypt({
      ...backup,
      plans: [{ ...budget, id: 'b2', amount: 50 }, debt, event],
    })
    expect((await importData(changed, pass)).planCount).toBe(0)
    const invalid = await encrypt({ ...backup, plans: [{ ...debt, amount: 5 }] })
    await expect(importData(invalid, pass)).rejects.toThrow()
    expect(collectAppData().plans).toEqual(backup.plans)
  })

  it('restores the linked negative split and counts later income only once', async () => {
    const { computePocketBalances } = await import('@/services/transactionService')
    const bill = await splitService.create(
      'Kafe',
      80000,
      0,
      0,
      false,
      [
        { name: 'A', isMe: true, amount: 0 },
        { name: 'B', amount: 0 },
      ],
      MAIN_POCKET_ID,
    )
    const file = await encrypt(collectAppData())
    localStorage.clear()
    await importData(file, pass)
    expect(splitService.getById(bill.id)?.expense_id).toBe(bill.expense_id)
    expect(computePocketBalances(await tx.getAll())[MAIN_POCKET_ID]).toBe(-40000)
    await tx.create({
      type: 'income',
      amount: 50000,
      description: 'Gaji',
      category: 'Gaji',
      date: '2025-01-01',
      pocketId: MAIN_POCKET_ID,
    })
    expect(computePocketBalances(await tx.getAll())[MAIN_POCKET_ID]).toBe(10000)
    expect(await tx.getAll()).toHaveLength(2)
  })

  it('restores 5000 rows including references once and rejects a stale preview', async () => {
    const row = await tx.create({
      type: 'income',
      amount: 50000,
      date: '2025-01-01',
      description: 'Gaji',
      category: 'Gaji',
      pocketId: MAIN_POCKET_ID,
    })
    const target = createGoal({
      name: 'A',
      icon: 'A',
      targetAmount: 1000,
      durationMonths: 2,
      type: 'investment',
    })
    await tx.createTransferToGoal(MAIN_POCKET_ID, target.id, 100)
    appendActivityEntry(target.id, '2025-02-01', 2, 'Simulation')
    recurringService.create({
      name: 'Sewa',
      amount: 1,
      type: 'expense',
      frequency: 'daily',
      pocket_id: MAIN_POCKET_ID,
      start_date: '2025-01-01',
    })
    const bill = await splitService.create(
      'Kafe',
      100,
      0,
      0,
      false,
      [
        { name: 'A', amount: 0, isMe: true },
        { name: 'B', amount: 0 },
      ],
      MAIN_POCKET_ID,
    )
    await splitService.setPayment(bill, 'B', true)
    const snapshot = collectAppData()
    for (let i = 3; i < 5000; i++) snapshot.transactions.push({ ...row, id: String(i) })
    const file = await encrypt(snapshot)
    localStorage.clear()
    const plan = await previewImport(file, pass)
    expect(plan.summary.mode).toBe('restore')
    await plan.apply()
    expect(collectAppData()).toEqual({ ...snapshot, exportedAt: expect.any(String) })
    expect((await importData(file, pass)).transactionCount).toBe(0)
    expect(collectAppData().transactions).toHaveLength(5000)
    const stale = await previewImport(file, pass)
    localStorage.setItem(keys.theme, 'dark')
    await expect(stale.apply()).rejects.toThrow()
  })
  it('reads version 1 without duplicating IDs or overwriting saved data', async () => {
    const row = await tx.create({
      type: 'income',
      amount: 10,
      date: '2025-01-01',
      description: 'Old',
      category: 'Other',
      pocketId: MAIN_POCKET_ID,
    })
    const file = await encrypt({
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      transactions: [row, { ...row, id: 'old2' }],
    })
    await expect(importData(file, 'incorrect')).rejects.toThrow('DECRYPT_FAILED')
    expect(await tx.getAll()).toHaveLength(1)
    expect((await importData(file, pass)).transactionCount).toBe(1)
    expect((await importData(file, pass)).transactionCount).toBe(0)
  })
  it('rejects malformed data and rolls back a quota failure', async () => {
    const raw = collectAppData()
    const before = localStorage.getItem(keys.pockets)
    const file = await encrypt({ ...raw, transactions: [{ id: 'x', amount: -33 }] })
    await expect(importData(file, pass)).rejects.toThrow()
    const plan = await previewImport(await encrypt(raw), pass)
    const write = localStorage.setItem
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, val) => {
      if (key === keys.recurring) throw new Error('quota')
      write(key, val)
    })
    await expect(plan.apply()).rejects.toThrow('quota')
    expect(localStorage.getItem(keys.transactions)).toBeNull()
    expect(localStorage.getItem(keys.pockets)).toBe(before)
  })
})

it('keeps an imported goal separate from cash on the receiving device', async () => {
  const { computeGoalPrincipal, computePocketBalances } = await import(
    '@/services/transactionService'
  )
  const goal = createGoal({ name: 'Trip', icon: 'A', durationMonths: 1, targetAmount: 500 })
  await tx.create({
    type: 'income',
    category: 'Salary',
    description: 'Monthly',
    amount: 500,
    pocketId: MAIN_POCKET_ID,
    date: '2025-01-01',
  })
  const allocation = await tx.createTransferToGoal(MAIN_POCKET_ID, goal.id, 200)
  const withdrawal = await tx.createWithdrawalFromGoal(goal.id, MAIN_POCKET_ID, 50)
  const file = await encrypt({
    exportedAt: new Date().toISOString(),
    exportType: 'goal',
    version: '1.0.0',
    goals: [goal],
    transactions: [allocation, withdrawal],
  })
  localStorage.clear()
  ensureMainPocket()
  await importData(file, pass)
  const rows = await tx.getAll()
  expect(computeGoalPrincipal(rows)[goal.id]).toBe(150)
  expect(computePocketBalances(rows)[MAIN_POCKET_ID] ?? 0).toBe(0)
})
