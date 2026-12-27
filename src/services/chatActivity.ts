import type { ActivityReport } from '@/types/chat'
import type { Transaction } from '@/types/transaction'
import { localDate } from '@/utils/localDate'
import { formatIDR } from '@/utils/currency'

// Time-specific answers use calendar days and ledger arithmetic on this device.
// A transfer between two pockets is neither new income nor spending.
export function activityReport(message: string, rows: Transaction[], locale: 'en' | 'id', now = new Date()): ActivityReport | undefined {
  const q = message.toLowerCase()
  const period = /hari ini|today/.test(q) ? 'today'
    : /minggu ini|this week/.test(q) ? 'week'
    : /bulan ini|this month/.test(q) ? 'month' : null
  if (!period || !/pengeluaran|belanja|habis|pemasukan|ringkas|pendapatan|transaksi|spen[dt]|expens|income|summary|transaction/.test(q)) return

  const start = new Date(now)
  if (period === 'month') start.setDate(1)
  if (period === 'week') start.setDate(start.getDate() - (start.getDay() + 6) % 7)
  const from = localDate(start)
  const to = localDate(now)
  let income = 0
  let spending = 0
  const totals = new Map<string, number>()
  for (const row of rows) {
    const date = row.date.slice(0, 10)
    if (date < from || date > to || row.type === 'transfer') continue
    if (row.type === 'income') income += row.amount
    else {
      spending += row.amount
      totals.set(row.category, (totals.get(row.category) ?? 0) + row.amount)
    }
  }
  const en = locale === 'en'
  const title = (en
    ? { today: 'Today', week: 'This week', month: 'This month' }
    : { today: 'Hari ini', week: 'Minggu ini', month: 'Bulan ini' })[period]
  return {
    title, income, spending,
    categories: [...totals].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, amount]) => ({ name, amount })),
  }
}

export function reportText(report: ActivityReport, en: boolean) {
  const { title, income, spending, categories } = report
  if (!income && !spending) {
    return '**' + title + '**\n' + (en ? 'No income or expenses recorded for this period.' : 'Belum ada pemasukan atau pengeluaran pada periode ini.')
  }
  const result = ['**' + title + '**',
    (en ? 'Income · ' : 'Pemasukan · ') + formatIDR(income),
    (en ? 'Expenses · ' : 'Pengeluaran · ') + formatIDR(spending),
    (en ? 'Net cash flow · ' : 'Selisih · ') + formatIDR(income - spending),
  ]
  if (categories.length) {
    result.push('', en ? '**Top spending categories**' : '**Pengeluaran terbesar**')
    for (const row of categories) result.push(row.name + ' · ' + formatIDR(row.amount))
  }
  return result.join('\n')
}
