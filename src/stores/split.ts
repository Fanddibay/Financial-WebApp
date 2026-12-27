import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Split } from '@/types/split'
import {
  splitService,
  computeFinalTotal,
  computeParticipantAmounts,
  computeItemizedParticipantShares,
  getMyPortion,
} from '@/services/splitService'
import { useTransactionStore } from '@/stores/transaction'

export const useSplitStore = defineStore('split', () => {
  const splits = ref<Split[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const txStore = useTransactionStore()

  function fetchSplits() {
    splits.value = splitService.getAll()
  }

  async function write<T>(operation: () => Promise<T>, updateLedger = true) {
    if (loading.value) throw new Error('SPLIT_BUSY')
    loading.value = true
    error.value = null
    try {
      const result = await operation()
      fetchSplits()
      if (updateLedger) await txStore.fetchTransactions()
      return result
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Gagal menyimpan patungan'
      if (error.value === 'STALE_SPLIT') fetchSplits()
      throw err
    } finally {
      loading.value = false
    }
  }

  const saveBill = (...args: Parameters<typeof splitService.save>) =>
    write(() => splitService.save(...args))
  const createSplitItemized = (...args: Parameters<typeof splitService.createItemized>) =>
    write(() => splitService.createItemized(...args))
  const createSplit = (...args: Parameters<typeof splitService.create>) =>
    write(() => splitService.create(...args))
  const updateSplit = (...args: Parameters<typeof splitService.update>) =>
    write(() => splitService.update(...args))
  const deleteSplit = (id: string) => write(() => splitService.delete(id))
  const setPayment = (...args: Parameters<typeof splitService.setPayment>) =>
    write(() => splitService.setPayment(...args), false)

  function getSplitById(id: string): Split | null {
    return splitService.getById(id)
  }

  return {
    splits,
    loading,
    error,
    fetchSplits,
    saveBill,
    setPayment,
    createSplit,
    createSplitItemized,
    updateSplit,
    deleteSplit,
    getSplitById,
    computeFinalTotal,
    computeParticipantAmounts,
    computeItemizedParticipantShares,
    getMyPortion,
  }
})
