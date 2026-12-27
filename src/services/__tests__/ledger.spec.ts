import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { transactionService as tx, computePocketBalances } from '../transactionService'
import { ensureMainPocket, MAIN_POCKET_ID, createPocket } from '../pocketService'
import { createGoal, deleteGoal, getAllGoals } from '../goalService'
import { recurringService as recurring, isDueToday } from '../recurringService'
import { splitService as splits, settlement } from '../splitService'

const payment = (amount: number, type: 'income' | 'expense' = 'expense') => ({
  type,
  amount,
  date: '2026-01-01',
  description: 'Kopi',
  category: 'Makanan',
  pocketId: MAIN_POCKET_ID,
})
const schedule = {
  name: 'Sewa',
  type: 'expense',
  amount: 10000,
  pocket_id: MAIN_POCKET_ID,
  frequency: 'daily',
  start_date: '2026-01-01',
} as const
const balance = async () => computePocketBalances(await tx.getAll())[MAIN_POCKET_ID]

beforeEach(() => {
  localStorage.clear()
  ensureMainPocket()
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 1, 28, 12))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('ledger writes', () => {
  it('commits a batch once or not at all, including retries', async () => {
    for (let i = 0; i < 2; i++) {
      await expect(tx.createBatch([payment(100, 'income'), payment(150)])).rejects.toThrow(
        'INSUFFICIENT',
      )
      expect(await tx.getAll()).toEqual([])
    }
    await tx.createBatch([payment(100, 'income'), payment(25)])
    expect(await balance()).toBe(75)
  })
  it('validates the resulting balance when editing, deleting or transferring', async () => {
    const [income, expense] = await tx.createBatch([payment(100, 'income'), payment(25)])
    await expect(tx.update(expense!.id, { amount: 125 })).rejects.toThrow('INSUFFICIENT')
    await expect(tx.delete(income!.id)).rejects.toThrow('INSUFFICIENT')
    const other = createPocket({ name: 'B', icon: 'B', type: 'spending' })
    await expect(tx.createTransfer(MAIN_POCKET_ID, other.id, 76)).rejects.toThrow('INSUFFICIENT')
    await tx.update(expense!.id, { amount: 100 })
    expect(await balance()).toBe(0)
  })
  it('keeps malformed existing storage intact', async () => {
    localStorage.setItem('financial_tracker_transactions', '{')
    await expect(tx.create(payment(10, 'income'))).rejects.toThrow()
    expect(localStorage.getItem('financial_tracker_transactions')).toBe('{')
  })
  it('returns goal principal to the main pocket without losing its history', async () => {
    const goal = createGoal({ name: 'A', icon: 'A', targetAmount: 150, durationMonths: 2 })
    await tx.create(payment(100, 'income'))
    await tx.createTransferToGoal(MAIN_POCKET_ID, goal.id, 50)
    await tx.createWithdrawalFromGoal(goal.id, MAIN_POCKET_ID, 20)
    await deleteGoal(goal.id)
    expect(getAllGoals()).toHaveLength(0)
    expect(await balance()).toBe(100)
    expect(await tx.getAll()).toHaveLength(4)
  })
  it('does not leave a negative balance after a failed split write', async () => {
    await tx.create(payment(10, 'income'))
    const original = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === 'financial_tracker_splits') throw new Error('quota')
      original.call(this, key, value)
    })
    await expect(
      splits.create(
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
      ),
    ).rejects.toThrow('quota')
    expect(await balance()).toBe(10)
    expect(splits.getAll()).toEqual([])
  })
})

describe('calendar dates', () => {
  it('generates only once for concurrent opens and reloads, including early morning', async () => {
    await tx.create(payment(50000, 'income'))
    recurring.create(schedule)
    vi.setSystemTime(new Date(2026, 1, 28, 1, 30))
    await Promise.all([recurring.processDueItems(), recurring.processDueItems()])
    vi.setSystemTime(new Date(2026, 1, 28, 12))
    await recurring.processDueItems()
    expect((await tx.getAll()).slice(1).map((t) => t.date)).toEqual(['2026-02-28'])
    expect(await balance()).toBe(40000)
  })
  it('clamps a monthly date to month end and retries unfunded entries later', async () => {
    const item = recurring.create({ ...schedule, frequency: 'monthly', start_date: '2026-01-31' })
    expect(isDueToday(item)).toBe(true)
    expect((await recurring.processDueItems()).count).toBe(0)
    expect(recurring.getById(item.id)?.last_generated_at).toBeNull()
    await tx.create(payment(50000, 'income'))
    expect((await recurring.processDueItems()).count).toBe(1)
  })
})

it('prevents deleting a pocket that funded a goal, and keeps the archive balanced', async () => {
  const account = createPocket({ name: 'B', icon: 'B', type: 'spending' })
  const goal = createGoal({ name: 'A', icon: 'A', targetAmount: 1000, durationMonths: 3 })
  await tx.create({ ...payment(100, 'income'), pocketId: account.id })
  await tx.createTransferToGoal(account.id, goal.id, 75)
  await expect(tx.deleteByPocketId(account.id)).rejects.toThrow()
  await deleteGoal(goal.id)
  const rows = await tx.getAll()
  await expect(tx.delete(rows[rows.length - 1]!.id)).rejects.toThrow()
  expect(computePocketBalances(await tx.getAll())).toEqual({
    [account.id]: 25,
    [MAIN_POCKET_ID]: 75,
  })
})

it('funds scheduled expenses from deposits on the same day and advances at midnight', async () => {
  recurring.create(schedule)
  recurring.create({ ...schedule, name: 'Pay', type: 'income' })
  expect((await recurring.processDueItems()).count).toBe(2)
  vi.setSystemTime(new Date(2026, 2, 1, 0, 0))
  expect((await recurring.processDueItems()).count).toBe(2)
  expect((await recurring.processDueItems()).count).toBe(0)
  expect(await balance()).toBe(0)
})

it('checks split edits and preserves both records on failure', async () => {
  await tx.create(payment(100, 'income'))
  const split = await splits.create(
    'Kafe',
    100,
    0,
    0,
    false,
    [
      { name: 'A', isMe: true, amount: 0 },
      { name: 'B', amount: 0 },
    ],
    MAIN_POCKET_ID,
  )
  const edited = await splits.update(split.id, { total_bill: 250 })
  expect(edited.expense_id).toBe(split.expense_id)
  expect(await balance()).toBe(-25)
  await expect(splits.update(split.id, { total_bill: -1 })).rejects.toThrow()
  expect(splits.getById(split.id)).toEqual(edited)
  expect(await balance()).toBe(-25)
  await splits.delete(split.id)
  expect(await balance()).toBe(100)
})

it('does not credit future deposits or count a retried daily return twice', async () => {
  const inv = await import('../investmentGoalService')
  const goal = createGoal({
    name: 'A',
    icon: 'A',
    targetAmount: 10000,
    durationMonths: 3,
    type: 'investment',
    annualReturnPercentage: 36.5,
  })
  const deposit = { ...payment(10000, 'income'), goalId: goal.id, date: '2026-02-27' }
  const run = () =>
    inv.runDailySimulation(
      { ...goal, lastReturnCalculationDate: '2026-02-24' },
      [deposit],
      inv.getActivityEntries,
      inv.appendActivityEntry,
      () => {},
    )
  expect(run()).toBe(20)
  expect(run()).toBe(0)
  expect(inv.getActivityEntries(goal.id).map((a) => a.date)).toEqual(['2026-02-28', '2026-02-27'])
})

it('localizes stored category IDs and preserves custom labels', async () => {
  const { categoryLabel } = await import('@/utils/categories')
  const [row] = await tx.createBatch([{ ...payment(100, 'income'), category: 'Gaji' }])
  expect(row!.categoryId).toBe('salary')
  expect(categoryLabel(row!.categoryId!, 'en')).toBe('Salary')
  expect(categoryLabel('Salary', 'id')).toBe('Gaji')
  expect(categoryLabel('Custom', 'id')).toBe('Custom')
})

describe('interactive transaction safeguards', () => {
  it('checks a batch against itself and current storage before committing', async () => {
    const row = payment(100, 'income')
    const guard = { checkDuplicates: true }
    await expect(tx.createBatch([row, row], guard)).rejects.toThrow('DUPLICATE_ENTRY')
    expect(await tx.getAll()).toHaveLength(0)
    await Promise.allSettled([tx.createBatch([row], guard), tx.createBatch([row], guard)])
    expect(await tx.getAll()).toHaveLength(1)
    await expect(
      tx.createBatch([payment(50), { ...row, description: ' KOPI ', category: 'Food' }], guard),
    ).rejects.toThrow('DUPLICATE_ENTRY')
    expect(await tx.getAll()).toHaveLength(1)
    await tx.createBatch([row], { checkDuplicates: false })
    expect(await balance()).toBe(200)
  })

  it('does not overwrite an edit made in another tab', async () => {
    const original = await tx.create(payment(200, 'income'))
    vi.advanceTimersByTime(5000)
    await tx.update(original.id, { amount: 300 })
    await expect(tx.update(original.id, { amount: 100 }, original.updatedAt)).rejects.toThrow(
      'STALE_ENTRY',
    )
    expect(await balance()).toBe(300)
  })
})

describe('split adjustments and tracking', () => {
  const people = [
    { name: 'Kamu', isMe: true, amount: 30000 },
    { name: 'Dara', amount: 50000 },
    { name: 'Ian', amount: 20000 },
  ]
  const draft = {
    place_name: 'Brunch',
    total_bill: 100000,
    mode: 'custom' as const,
    participants: people,
    tax_percent: 0,
    service_percent: 0,
    exclude_service_for_me: false,
    pocket_id: MAIN_POCKET_ID,
  }
  beforeEach(async () => {
    await tx.create(payment(100000, 'income'))
  })
  it('writes exactly my share, keeps the linked row on edit and never books manual collections', async () => {
    const row = await splits.save(draft)
    expect(await balance()).toBe(70000)
    const equal = await splits.save({ ...draft, mode: 'equal' }, row)
    expect(equal.expense_id).toBe(row.expense_id)
    expect(equal.participants.map((p) => p.amount)).toEqual([33333, 33334, 33333])
    expect(await balance()).toBe(66667)
    const before = await tx.getAll()
    const paid = await splits.setPayment(equal, 'Dara', true)
    expect(paid.participants[1]?.paid_at).toBeTruthy()
    await expect(splits.setPayment(equal, 'Ian', true)).rejects.toThrow('STALE_SPLIT')
    await expect(splits.setPayment(paid, 'Kamu', true)).rejects.toThrow()
    await expect(splits.save(draft, paid)).rejects.toThrow('SPLIT_PAID')
    const reset = await splits.setPayment(paid, 'Dara', false)
    expect(reset.participants.some((p) => p.paid_at)).toBe(false)
    expect(await tx.getAll()).toEqual(before)
    await expect(splits.save(draft, equal)).rejects.toThrow('STALE_SPLIT')
  })
  it('does not treat old bills as debt without explicit tracking', async () => {
    const row = await splits.save(draft)
    delete row.mode
    delete row.tracking
    delete row.final_total
    localStorage.setItem('financial_tracker_splits', JSON.stringify([row]))
    expect(settlement(splits.getAll()[0]!)).toMatchObject({ status: 'untracked', due: 0 })
    const tracked = await splits.setPayment(row)
    expect(settlement(tracked)).toMatchObject({ status: 'open', due: 70000 })
    expect(await balance()).toBe(70000)
  })
  it('rejects incomplete, negative or ambiguous shares and unsafe totals atomically', async () => {
    for (const participants of [
      people.slice(0, 2),
      [people[0]!, { name: 'X', amount: -1 }, { name: 'Y', amount: 70001 }],
      [people[0]!, { name: 'A', amount: 40000 }, { name: ' a', amount: 30000 }],
      [people[0]!, { name: 'A', amount: 40000.5 }, { name: 'B', amount: 29999.5 }],
    ])
      await expect(splits.save({ ...draft, participants })).rejects.toThrow()
    await expect(
      splits.save({
        ...draft,
        mode: 'equal',
        total_bill: Number.MAX_SAFE_INTEGER,
        tax_percent: 10,
      }),
    ).rejects.toThrow()
    expect(await balance()).toBe(100000)
    expect(splits.getAll()).toEqual([])
  })
  it('shares one item once, includes extra orders, taxes and fixed discount', async () => {
    const items = [
      { name: 'Pizza', price: 60001, participant_name: 'Kamu', shared: true },
      { name: 'Teh', price: 3000, participant_name: 'Ian' },
    ]
    const row = await splits.createItemized(
      'Kafe',
      items,
      people,
      10,
      5,
      false,
      MAIN_POCKET_ID,
      false,
      9001,
    )
    expect(row.final_total).toBe(63450)
    expect(row.participants.map((p) => p.subtotal)).toEqual([20000, 20001, 23000])
    expect(row.participants.reduce((s, p) => s + p.amount, 0)).toBe(row.final_total)
    expect(await balance()).toBe(100000 - row.my_portion)
    await expect(splits.update(row.id, { discount: 72451 })).rejects.toThrow()
    expect(splits.getById(row.id)).toEqual(row)
  })
})

describe('split bill with a negative pocket balance', () => {
  const people = [
    { name: 'Kamu', amount: 0, isMe: true },
    { name: 'Dara', amount: 0 },
  ]
  const bill = (total: number, pocket = MAIN_POCKET_ID) =>
    splits.create('Kafe', total, 0, 0, false, people, pocket)

  it('posts only my share and offsets partial and excess income without a repayment row', async () => {
    const split = await bill(100000)
    expect(await balance()).toBe(-50000)
    await splits.setPayment(split, 'Dara', true)
    expect(await balance()).toBe(-50000)
    await tx.create(payment(20000, 'income'))
    expect(await balance()).toBe(-30000)
    await tx.create(payment(45000, 'income'))
    expect(await balance()).toBe(15000)
    expect(await tx.getAll()).toMatchObject([
      { type: 'expense', amount: 50000, referenceId: split.id, id: split.expense_id },
      { type: 'income', amount: 20000 },
      { type: 'income', amount: 45000 },
    ])
    await expect(tx.create(payment(15001))).rejects.toThrow('INSUFFICIENT_POCKET_BALANCE')
    await tx.create(payment(15000))
    expect(await balance()).toBe(0)
  })

  it('keeps deficits in the selected pocket across multiple splits, updates, moves and deletes', async () => {
    const other = createPocket({ name: 'Jajan', icon: 'B', type: 'spending' })
    await tx.create(payment(10000, 'income'))
    const first = await bill(50000)
    const second = await bill(30000)
    expect(await balance()).toBe(-30000)
    await tx.create({ ...payment(10000, 'income'), pocketId: other.id })
    expect(await balance()).toBe(-30000)
    const edited = await splits.update(first.id, { total_bill: 70000 })
    expect(edited.expense_id).toBe(first.expense_id)
    expect(await balance()).toBe(-40000)
    await splits.update(first.id, { pocket_id: other.id })
    expect(computePocketBalances(await tx.getAll())).toMatchObject({
      [MAIN_POCKET_ID]: -5000,
      [other.id]: -25000,
    })
    await splits.delete(second.id)
    expect(await balance()).toBe(10000)
    await tx.create({ ...payment(25000, 'income'), pocketId: other.id })
    expect(computePocketBalances(await tx.getAll())[other.id]).toBe(0)
    expect((await tx.getAll()).filter((row) => row.referenceType === 'split')).toHaveLength(1)
  })

  it('accepts shared receipt items but never grants overdraft to other writers or forged references', async () => {
    const split = await splits.createItemized(
      'Struk',
      [{ name: 'Pizza', participant_name: 'Kamu', price: 50000, shared: true }],
      people,
      10,
      0,
      false,
      MAIN_POCKET_ID,
      false,
      5000,
    )
    const other = createPocket({ name: 'Lain', icon: 'B', type: 'spending' })
    const goal = createGoal({ name: 'A', icon: 'A', targetAmount: 100, durationMonths: 2 })
    await tx.create({ ...payment(100, 'income'), goalId: goal.id })
    expect(await balance()).toBe(-25000)
    await expect(tx.create(payment(1))).rejects.toThrow('INSUFFICIENT_POCKET_BALANCE')
    await expect(
      tx.create({ ...payment(1), referenceType: 'split', referenceId: split.id }),
    ).rejects.toThrow('INSUFFICIENT_POCKET_BALANCE')
    await expect(tx.createTransfer(MAIN_POCKET_ID, other.id, 1)).rejects.toThrow('INSUFFICIENT')
    await expect(tx.createTransferToGoal(MAIN_POCKET_ID, goal.id, 1)).rejects.toThrow(
      'INSUFFICIENT',
    )
    await expect(tx.createWithdrawalFromGoal(goal.id, MAIN_POCKET_ID, 101)).rejects.toThrow(
      'INSUFFICIENT_GOAL_BALANCE',
    )
    recurring.create(schedule)
    expect((await recurring.processDueItems()).count).toBe(0)
    expect(await balance()).toBe(-25000)
    await tx.delete(split.expense_id!)
    expect((await balance()) ?? 0).toBe(0)
    expect(splits.getAll()).toHaveLength(0)
  })

  it('rejects unsafe cumulative amounts and invalid pockets without leaving a split behind', async () => {
    const draft = {
      mode: 'custom' as const,
      place_name: '',
      pocket_id: MAIN_POCKET_ID,
      total_bill: Number.MAX_SAFE_INTEGER,
      tax_percent: 0,
      service_percent: 0,
      exclude_service_for_me: false,
      participants: [
        { name: 'Kamu', isMe: true, amount: Number.MAX_SAFE_INTEGER },
        { name: 'Dara', amount: 0 },
      ],
    }
    await splits.save(draft)
    await expect(bill(10)).rejects.toThrow('Saldo tidak valid')
    await expect(bill(100, 'missing')).rejects.toThrow('Kantong tidak ditemukan')
    expect(await balance()).toBe(-Number.MAX_SAFE_INTEGER)
    expect(splits.getAll()).toHaveLength(1)
    expect(await tx.getAll()).toHaveLength(1)
  })
})
