import id from '@/i18n/id'
import en from '@/i18n/en'

const names = [
  'Salary',
  'Freelance',
  'Investment',
  'Gift',
  'Other',
  'Food',
  'Transport',
  'Shopping',
  'Bills',
  'Entertainment',
  'Health',
  'Coffee',
] as const
const categories = new Map<string, (typeof names)[number]>()
for (const name of names) {
  const key = `category${name}` as const
  for (const label of [name, id.transaction[key], en.transaction[key]])
    categories.set(label.toLowerCase(), name)
}

export function categoryId(label: string) {
  return categories.get(label.trim().toLowerCase())?.toLowerCase()
}

export function categoryLabel(label: string, locale: string) {
  const key = categories.get(label?.trim().toLowerCase())
  return key ? (locale === 'en' ? en : id).transaction[`category${key}`] : label
}
