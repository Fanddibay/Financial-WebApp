import { ref, computed } from 'vue'
import { supabase } from '@/services/supabase'
import type { AuditLog, AdminAuditFilters } from '@/types/admin'

/**
 * Composable for admin audit logs
 * Handles fetching and filtering audit log entries
 */
export function useAdminAuditLogs() {
  const logs = ref<AuditLog[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  const filters = ref<AdminAuditFilters>({
    action: 'all',
    search: '',
  })

  // Filtered logs
  const filteredLogs = computed(() => {
    let result = [...logs.value]

    // Filter by action
    if (filters.value.action !== 'all') {
      result = result.filter((log) => log.action === filters.value.action)
    }

    // Filter by search
    if (filters.value.search.trim()) {
      const searchLower = filters.value.search.trim().toLowerCase()
      result = result.filter((log) => {
        const token = log.license_token || ''
        const performedBy = log.performed_by || ''
        const details = log.details || ''
        return (
          token.toLowerCase().includes(searchLower) ||
          performedBy.toLowerCase().includes(searchLower) ||
          details.toLowerCase().includes(searchLower)
        )
      })
    }

    // Sort by created_at (newest first)
    return result.sort((a, b) => {
      const dateA = a.created_at || ''
      const dateB = b.created_at || ''
      return dateB.localeCompare(dateA)
    })
  })

  /**
   * Fetch audit logs
   */
  async function fetchAuditLogs(limit = 100) {
    loading.value = true
    error.value = null
    try {
      const { data, error: loadError } = await supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(typeof limit === 'number' ? limit : 100)
        .returns<AuditLog[]>()
      if (loadError) throw loadError
      logs.value = data ?? []
    } catch {
      logs.value = []
      error.value = 'Database error. Check your network, admin permissions and migration status.'
    } finally {
      loading.value = false
    }
  }

  /**
   * Format timestamp for display
   */
  function formatTimestamp(timestamp: string | null | undefined): string {
    if (!timestamp) return 'N/A'

    try {
      const date = new Date(timestamp)
      const now = new Date()
      const diffMs = now.getTime() - date.getTime()
      const diffMins = Math.floor(diffMs / 60000)
      const diffHours = Math.floor(diffMs / 3600000)
      const diffDays = Math.floor(diffMs / 86400000)

      if (diffMins < 1) return 'Just now'
      if (diffMins < 60) return `${diffMins}m ago`
      if (diffHours < 24) return `${diffHours}h ago`
      if (diffDays < 7) return `${diffDays}d ago`

      // Format as date
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return timestamp
    }
  }

  /**
   * Format full timestamp for detailed view
   */
  function formatFullTimestamp(timestamp: string | null | undefined): string {
    if (!timestamp) return 'N/A'

    try {
      const date = new Date(timestamp)
      return date.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    } catch {
      return timestamp
    }
  }

  /**
   * Shorten token for display
   */
  function shortenToken(token: string | null): string {
    if (!token) return 'N/A'
    if (token.length <= 12) return token
    return `${token.substring(0, 6)}...${token.substring(token.length - 6)}`
  }

  return {
    logs,
    loading,
    error,
    filters,
    filteredLogs,
    fetchAuditLogs,
    formatTimestamp,
    formatFullTimestamp,
    shortenToken,
  }
}
