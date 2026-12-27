import { readList, withLedgerLock, commitStorage, newId, keys } from './storage'
import { localDate } from '@/utils/localDate'
import type { Split, SplitParticipant, SplitItem, SplitMode } from '@/types/split'
import { changeLedger, newEntry } from '@/services/transactionService'

const STORAGE_KEY = keys.splits

function generateId(): string {
  return 'split-' + newId()
}

function getSplits(): Split[] {
  return readList<Split>(STORAGE_KEY)
}

function saveSplit(split: Split, previous?: Split) {
  const names = split.participants.map((p) => p.name.trim().toLowerCase())
  if (
    names.length < 2 ||
    names.some((n) => !n) ||
    new Set(names).size !== names.length ||
    split.participants.filter((p) => p.isMe).length !== 1
  )
    throw new Error('Periksa nama peserta patungan.')
  if (
    !Number.isSafeInteger(split.total_bill) ||
    split.total_bill <= 0 ||
    !Number.isSafeInteger(split.discount ?? 0) ||
    (split.discount ?? 0) < 0 ||
    !Number.isSafeInteger(getSplitTotal(split)) ||
    getSplitTotal(split) <= 0 ||
    split.participants.some((p) => !Number.isSafeInteger(p.amount) || p.amount < 0) ||
    ![split.tax_percent, split.service_percent].every(
      (n) => Number.isFinite(n) && n >= 0 && n <= 100,
    ) ||
    split.items?.some(
      (i) =>
        !split.participants.some((p) => p.name === i.participant_name) ||
        !i.name.trim() ||
        (i.qty != null && (!Number.isSafeInteger(i.qty) || i.qty < 1)) ||
        (i.unit_price != null &&
          (!Number.isSafeInteger(i.unit_price) || (i.qty ?? 1) * i.unit_price !== i.price)) ||
        !Number.isSafeInteger(i.price) ||
        i.price <= 0,
    ) ||
    split.participants.reduce((sum, p) => sum + p.amount, 0) !==
      computeFinalTotal(split.total_bill, split.tax_percent, split.service_percent) -
        (split.discount ?? 0)
  ) {
    throw new Error('Periksa nominal dan pembagian patungan.')
  }
  return changeLedger((rows, related) => {
    const list = getSplits()
    const index = list.findIndex((s) => s.id === split.id)
    const old = list[index]
    if (previous && (!old || old.updated_at !== previous.updated_at)) throw new Error('STALE_SPLIT')
    if (old?.participants.some((p) => p.paid_at)) throw new Error('SPLIT_PAID')
    if (old) split.updated_at = nextRevision(old)
    const txIndex = rows.findIndex((t) => t.id === old?.expense_id)
    const tx = rows[txIndex]
    if (old?.expense_id && (!tx || tx.referenceId !== split.id || tx.referenceType !== 'split'))
      throw new Error('Transaksi patungan tidak ditemukan.')
    const entry = newEntry({
      type: 'expense',
      amount: split.my_portion,
      pocketId: split.pocket_id,
      referenceType: 'split',
      referenceId: split.id,
      description: split.place_name ? 'Patungan: ' + split.place_name : 'Patungan',
      category: tx?.category ?? 'Makanan',
      date: tx?.date ?? localDate(),
    })
    if (tx) rows[txIndex] = { ...entry, id: tx.id, createdAt: tx.createdAt }
    else rows.push(entry)
    split.expense_id = tx?.id ?? entry.id
    if (old) list[index] = split
    else list.push(split)
    related[STORAGE_KEY] = JSON.stringify(list)
    return split
  }, split)
}

/**
 * Compute final total: total_bill + tax + service
 * When exclude_service_for_me: user's portion excludes their share of service
 */
export function computeFinalTotal(
  totalBill: number,
  taxPercent: number,
  servicePercent: number,
): number {
  const tax = (totalBill * taxPercent) / 100
  const service = (totalBill * servicePercent) / 100
  return totalBill + Math.round(tax) + Math.round(service)
}

function nextRevision(split: Split) {
  const epoch = Date.parse(split.updated_at)
  return new Date(
    Number.isFinite(epoch) ? Math.max(Date.now(), epoch + 1) : Date.now(),
  ).toISOString()
}

export function getSplitTotal(split: Split) {
  return (
    split.final_total ??
    computeFinalTotal(
      split.subtotal ?? split.total_bill,
      split.tax_percent,
      split.service_percent,
    ) - (split.discount ?? 0)
  )
}

export function settlement(split: Split) {
  const others = split.participants.filter((p) => !p.isMe && p.amount > 0)
  const unpaid = others.filter((p) => !p.paid_at)
  const due = split.tracking ? unpaid.reduce((total, p) => total + p.amount, 0) : 0
  return {
    due,
    total: others.length,
    paid: others.length - unpaid.length,
    status: !split.tracking ? 'untracked' : due ? 'open' : 'settled',
  }
}

// Rounding cumulative shares keeps the final sum exact without negative remainders.
function allocate(total: number, weights: number[]) {
  const sum = weights.reduce((a, b) => a + b, 0)
  let cumulative = 0
  let allocated = 0
  return weights.map((weight) => {
    cumulative += weight
    const product = total * cumulative
    const next = !sum
      ? 0
      : !Number.isSafeInteger(product) && [total, cumulative, sum].every(Number.isSafeInteger)
        ? Number((BigInt(total) * BigInt(cumulative) + BigInt(Math.floor(sum / 2))) / BigInt(sum))
        : Math.round(product / sum)
    const amount = next - allocated
    allocated = next
    return amount
  })
}

/**
 * Split amount evenly across participants.
 * If exclude_service_for_me, the "me" participant gets a reduced share (no service portion).
 */
export function computeParticipantAmounts(
  finalTotal: number,
  participants: SplitParticipant[],
  excludeServiceForMe: boolean,
  totalBill: number,
  _taxPercent: number,
  servicePercent: number,
): SplitParticipant[] {
  const service =
    excludeServiceForMe && participants.length > 1
      ? Math.round((totalBill * servicePercent) / 100)
      : 0
  const base = allocate(
    Math.round(finalTotal) - service,
    participants.map(() => 1),
  )
  const extra = allocate(
    service,
    participants.map((p) => (p.isMe ? 0 : 1)),
  )
  return participants.map((p, i) => ({ ...p, amount: base[i]! + extra[i]! }))
}

export function getMyPortion(participants: SplitParticipant[]): number {
  const me = participants.find((p) => p.isMe)
  return me?.amount ?? 0
}

export function attributedItems(items: SplitItem[], people: { name: string }[]): SplitItem[] {
  return items.flatMap((item) => {
    if (!item.shared) return [item]
    const prices = allocate(
      item.price,
      people.map(() => 1),
    )
    return people.map((p, i) => ({
      ...item,
      participant_name: p.name,
      qty: 1,
      unit_price: prices[i]!,
      price: prices[i]!,
    }))
  })
}

/**
 * Itemized split: per-person subtotal from items, then tax & service.
 * - If splitTaxAndServiceEqually: tax and service are split equally among participants.
 * - Else: proportional to each person's subtotal share.
 * If exclude_service_for_me: user's service = 0, redistribute to others.
 */
export function computeItemizedParticipantShares(
  items: SplitItem[],
  participantNames: { name: string; isMe?: boolean }[],
  taxPercent: number,
  servicePercent: number,
  excludeServiceForMe: boolean,
  splitTaxAndServiceEqually = false,
  discount = 0,
): SplitParticipant[] {
  const subtotal = items.reduce((s, i) => s + i.price, 0)
  if (subtotal <= 0 || participantNames.length === 0) {
    return participantNames.map((p) => ({
      ...p,
      amount: 0,
      subtotal: 0,
      tax_share: 0,
      service_share: 0,
      total_share: 0,
    }))
  }

  const tax = Math.round((subtotal * taxPercent) / 100)
  const service = Math.round((subtotal * servicePercent) / 100)
  const byName = new Map<string, number>()
  for (const item of attributedItems(items, participantNames))
    byName.set(item.participant_name, (byName.get(item.participant_name) ?? 0) + item.price)
  const shares = participantNames.map((p) => byName.get(p.name) ?? 0)
  const weights = splitTaxAndServiceEqually ? shares.map(() => 1) : shares
  const taxes = allocate(tax, weights)
  const eligible = participantNames.map((p) => (excludeServiceForMe && p.isMe ? 0 : 1))
  const serviceWeights = weights.map((w, i) => w * eligible[i]!)
  const fees = allocate(service, serviceWeights.some(Boolean) ? serviceWeights : eligible)
  const gross = shares.map((value, i) => value + taxes[i]! + fees[i]!)
  const discounts = allocate(discount, gross)
  return participantNames.map((p, i) => {
    const amount = gross[i]! - discounts[i]!
    return {
      ...p,
      amount,
      subtotal: shares[i]!,
      discount_share: discounts[i]!,
      tax_share: taxes[i]!,
      service_share: fees[i]!,
      total_share: amount,
    }
  })
}

type Person = Pick<SplitParticipant, 'name' | 'isMe'>
export type BillDraft = Pick<
  Split,
  | 'place_name'
  | 'pocket_id'
  | 'total_bill'
  | 'tax_percent'
  | 'service_percent'
  | 'exclude_service_for_me'
  | 'split_tax_service_equally'
  | 'items'
  | 'discount'
  | 'participants'
> & { mode: SplitMode }
type BillUpdates = Partial<BillDraft> & { participantNames?: Person[] }

export const splitService = {
  getAll(): Split[] {
    return getSplits()
  },

  getById(id: string): Split | null {
    return getSplits().find((s) => s.id === id) ?? null
  },

  // A manual receipt acknowledgement never creates an income or edits the expense.
  async setPayment(snapshot: Split, name?: string, paid = false) {
    return withLedgerLock(() => {
      const list = getSplits()
      const current = list.find((row) => row.id === snapshot.id)
      if (!current || current.updated_at !== snapshot.updated_at) throw new Error('STALE_SPLIT')
      if (name !== undefined) {
        const person = current.participants.find((p) => p.name === name && !p.isMe && p.amount > 0)
        if (!current.tracking || !person) throw new Error('INVALID_PARTICIPANT')
        if (paid) person.paid_at = new Date().toISOString()
        else delete person.paid_at
      }
      current.tracking = true
      current.updated_at = nextRevision(current)
      commitStorage({ [STORAGE_KEY]: JSON.stringify(list) })
      return current
    })
  },

  async save(draft: BillDraft, previous?: Split): Promise<Split> {
    const {
      place_name,
      pocket_id,
      tax_percent: tax,
      service_percent: service,
      exclude_service_for_me: exempt,
      mode,
    } = draft
    const now = new Date().toISOString()
    const items = mode === 'items' ? draft.items : undefined
    const subtotal =
      mode === 'items' ? (items?.reduce((sum, item) => sum + item.price, 0) ?? 0) : draft.total_bill
    const discount = mode === 'items' ? (draft.discount ?? 0) : 0
    const total = computeFinalTotal(subtotal, tax, service) - discount
    const participants = draft.participants.map(({ name, isMe, amount }) => ({
      name: name.trim(),
      isMe,
      amount,
    }))
    const shares =
      mode === 'items'
        ? computeItemizedParticipantShares(
            items ?? [],
            participants,
            tax,
            service,
            exempt,
            draft.split_tax_service_equally,
            discount,
          )
        : mode === 'equal'
          ? computeParticipantAmounts(total, participants, exempt, subtotal, tax, service)
          : participants
    const row: Split = {
      id: previous?.id ?? generateId(),
      created_at: previous?.created_at ?? now,
      updated_at: now,
      tracking: previous ? previous.tracking : true,
      place_name: place_name.trim(),
      pocket_id,
      mode,
      total_bill: subtotal,
      final_total: total,
      tax_percent: tax,
      service_percent: service,
      exclude_service_for_me: exempt,
      ...(mode === 'items'
        ? { items, discount, subtotal, split_tax_service_equally: draft.split_tax_service_equally }
        : {}),
      participants: shares,
      my_portion: getMyPortion(shares),
      expense_id: previous?.expense_id ?? null,
    }
    return saveSplit(row, previous)
  },

  async createItemized(
    placeName: string,
    items: SplitItem[],
    participantNames: Person[],
    taxPercent: number,
    servicePercent: number,
    excludeServiceForMe: boolean,
    pocketId: string,
    splitTaxAndServiceEqually = false,
    discount = 0,
  ) {
    return this.save({
      mode: 'items',
      place_name: placeName,
      pocket_id: pocketId,
      total_bill: 0,
      items,
      participants: participantNames.map((p) => ({ ...p, amount: 0 })),
      tax_percent: taxPercent,
      service_percent: servicePercent,
      exclude_service_for_me: excludeServiceForMe,
      split_tax_service_equally: splitTaxAndServiceEqually,
      discount,
    })
  },

  async create(
    placeName: string,
    totalBill: number,
    taxPercent: number,
    servicePercent: number,
    excludeServiceForMe: boolean,
    participants: SplitParticipant[],
    pocketId: string,
  ) {
    return this.save({
      mode: 'equal',
      place_name: placeName,
      total_bill: totalBill,
      tax_percent: taxPercent,
      service_percent: servicePercent,
      exclude_service_for_me: excludeServiceForMe,
      participants,
      pocket_id: pocketId,
    })
  },

  async updateItemized(id: string, updates: BillUpdates) {
    return this.update(id, { ...updates, mode: 'items' })
  },

  async update(id: string, updates: BillUpdates) {
    const old = this.getById(id)
    if (!old) throw new Error('Split not found')
    const participants =
      updates.participantNames?.map((p) => ({ ...p, amount: 0 })) ??
      updates.participants ??
      old.participants
    return this.save(
      {
        ...old,
        ...updates,
        participants,
        mode: updates.mode ?? old.mode ?? (old.items?.length ? 'items' : 'equal'),
      },
      old,
    )
  },

  async delete(id: string): Promise<void> {
    await changeLedger((rows, related) => {
      const splits = getSplits()
      const split = splits.find((s) => s.id === id)
      if (!split) return
      const idx = rows.findIndex((t) => t.id === split.expense_id && t.referenceId === id)
      if (idx >= 0) rows.splice(idx, 1)
      related[STORAGE_KEY] = JSON.stringify(splits.filter((s) => s.id !== id))
    })
  },
}
