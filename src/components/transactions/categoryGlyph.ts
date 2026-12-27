import { getCategoryIcon } from '@/utils/categoryIcons'
import {
  Banknote,
  BriefcaseBusiness,
  CarFront,
  ChartNoAxesCombined,
  Coffee,
  Gamepad2,
  Gift,
  HeartPulse,
  Package,
  ReceiptText,
  ShoppingBag,
  Utensils,
} from '@lucide/vue'

const icons = new Map<string, typeof Package>([
  ['🍽️', Utensils],
  ['🚗', CarFront],
  ['🛍️', ShoppingBag],
  ['📋', ReceiptText],
  ['🎮', Gamepad2],
  ['🏥', HeartPulse],
  ['☕', Coffee],
  ['📈', ChartNoAxesCombined],
  ['💵', Banknote],
  ['💼', BriefcaseBusiness],
  ['💰', Banknote],
  ['🎁', Gift],
] as const)

export function categoryGlyph(category: string, type: 'income' | 'expense') {
  return icons.get(getCategoryIcon(category, type)) ?? Package
}
