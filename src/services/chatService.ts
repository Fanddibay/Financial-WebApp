import { reportText } from './chatActivity'
import { useTokenStore } from '@/stores/token'
import { callFunction } from './licenseService'
import type { ChatContext } from '@/types/chat'
import type { FinancialAnalysis } from './financialAI'

/**
 * Chat Service Interface
 * Modular design to support different AI providers (OpenAI, Anthropic, etc.)
 */
export interface IChatService {
  sendMessage(message: string, context?: ChatContext): Promise<string>
}

/**
 * Local AI Chat Service
 * Uses local financial analysis without external API
 * Provides intelligent, Indonesian-focused financial insights
 * Works with summarized data (no raw sensitive data)
 */
class LocalAIChatService implements IChatService {
  async sendMessage(message: string, context?: ChatContext): Promise<string> {
    const locale = context?.locale === 'en' ? 'en' : 'id'
    const tx = context?.transactions
    const analysis: FinancialAnalysis = tx
      ? {
          totalIncome: tx.totalIncome,
          totalExpenses: tx.totalExpenses,
          balance: tx.balance,
          incomeCount: tx.incomeCount || 0,
          expenseCount: tx.expenseCount || 0,
          categoryBreakdown: tx.categoryBreakdown || [],
          monthlyTrends: tx.monthlyTrends || [],
          weeklyTrends: tx.weeklyTrends || [],
          topSpendingCategories: tx.topSpendingCategories || [],
          averageDailyExpense: tx.averageDailyExpense || 0,
          savingsRate: tx.savingsRate || 0,
          overspendingCategories: tx.overspendingCategories || [],
          goals: context.goals,
          totalAssets: context.totalAssets,
          pockets: context.pockets,
        }
      : {
          totalIncome: 0,
          totalExpenses: 0,
          balance: 0,
          incomeCount: 0,
          expenseCount: 0,
          categoryBreakdown: [],
          monthlyTrends: [],
          weeklyTrends: [],
          topSpendingCategories: [],
          averageDailyExpense: 0,
          savingsRate: 0,
          overspendingCategories: [],
          goals: context?.goals,
          totalAssets: context?.totalAssets,
          pockets: context?.pockets,
        }

    const { LocalFinancialAI } = await import('./financialAI')
    const ai = new LocalFinancialAI(analysis)
    return await ai.processMessage(message, locale)
  }
}

const local = new LocalAIChatService()
export const chatService: IChatService = {
  async sendMessage(message, context) {
    if (context?.report) return reportText(context.report, context.locale === 'en')
    if (
      import.meta.env.VITE_EXTERNAL_CHAT === 'true' &&
      navigator.onLine &&
      message.length <= 1500
    ) {
      const store = useTokenStore()
      const prompt =
        context?.locale === 'en'
          ? 'Send this message, income, expenses and balance to OpenAI via Minfan? Cancel to use local chat.'
          : 'Kirim pesan ini, total pemasukan, pengeluaran dan saldo ke OpenAI melalui Minfan? Pilih Batal untuk memakai chat lokal.'
      if (store.isLicenseActive && window.confirm(prompt)) {
        const tx = context?.transactions
        try {
          const { reply } = await callFunction(
            'minfan',
            {
              consent: true,
              message,
              locale: context?.locale,
              totalIncome: tx?.totalIncome,
              totalExpenses: tx?.totalExpenses,
              balance: tx?.balance,
              licenseKey: store.tokenState.licenseToken,
              deviceId: store.tokenState.deviceId,
            },
            26000,
          )
          if (typeof reply === 'string' && reply.trim()) return reply
        } catch {
          // A failed request should never block the offline assistant.
        }
      }
    }
    return local.sendMessage(message, context)
  },
}
