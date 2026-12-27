import type { Transaction } from './transaction'

export interface ActivityDay {
  id: string
  date: string
  entries: Transaction[]
}
