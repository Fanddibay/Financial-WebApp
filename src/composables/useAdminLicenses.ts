import { ref, computed, watch } from 'vue'
import { supabase } from '@/services/supabase'
import type { LicenseToken, AdminLicenseFilters } from '@/types/admin'

/**
 * Composable for admin license management
 * Handles fetching, activating, and deactivating license tokens
 */
export function useAdminLicenses() {
  const licenses = ref<LicenseToken[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  const filters = ref<AdminLicenseFilters>({
    status: 'all',
    search: '',
  })

  // Pagination state
  const currentPage = ref(1)
  const rowsPerPage = ref<5 | 10 | 15>(10)

  // Filtered licenses (before pagination)
  const filteredLicenses = computed(() => {
    let result = [...licenses.value]

    // Filter by status
    if (filters.value.status !== 'all') {
      result = result.filter((license) => license.status === filters.value.status)
    }

    // Filter by search
    if (filters.value.search.trim()) {
      const searchLower = filters.value.search.trim().toLowerCase()
      result = result.filter((license) => license.token.toLowerCase().includes(searchLower))
    }

    // Sort by activated_at (newest first)
    return result.sort((a, b) => {
      const dateA = a.activated_at || ''
      const dateB = b.activated_at || ''
      return dateB.localeCompare(dateA)
    })
  })

  // Paginated licenses (after pagination)
  const paginatedLicenses = computed(() => {
    const start = (currentPage.value - 1) * rowsPerPage.value
    const end = start + rowsPerPage.value
    return filteredLicenses.value.slice(start, end)
  })

  // Pagination info
  const paginationInfo = computed(() => {
    const total = filteredLicenses.value.length
    const totalPages = Math.ceil(total / rowsPerPage.value)
    const start = total === 0 ? 0 : (currentPage.value - 1) * rowsPerPage.value + 1
    const end = Math.min(currentPage.value * rowsPerPage.value, total)

    return {
      total,
      totalPages,
      currentPage: currentPage.value,
      start,
      end,
      hasNextPage: currentPage.value < totalPages,
      hasPrevPage: currentPage.value > 1,
    }
  })

  // Stats
  const stats = computed(() => {
    const total = licenses.value.length
    const active = licenses.value.filter((l) => l.status === 'active').length
    const inactive = licenses.value.filter((l) => l.status === 'inactive').length
    const disabled = licenses.value.filter((l) => l.status === 'disabled').length

    return { total, active, inactive, disabled }
  })

  /**
   * Fetch all license tokens
   */
  async function fetchLicenses() {
    try {
      loading.value = true
      error.value = null

      const { data, error: fetchError } = await supabase
        .from('license_tokens')
        .select('*')
        .order('activated_at', { ascending: false, nullsFirst: false })

      if (fetchError) {
        throw fetchError
      }

      licenses.value = (data || []).map((item) => ({
        token: item.token,
        device_id: item.device_id || null,
        status: (item.status || 'inactive') as 'active' | 'inactive' | 'disabled',
        activated_at: item.activated_at || null,
      }))
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to fetch licenses'
      licenses.value = []
    } finally {
      loading.value = false
    }
  }

  /**
   * Activate a license token
   */
  async function activateLicense(token: string) {
    try {
      loading.value = true
      error.value = null

      const { error: updateError } = await supabase
        .from('license_tokens')
        .update({
          status: 'active',
          activated_at: new Date().toISOString(),
        })
        .eq('token', token)
        .neq('status', 'disabled')
        .select('status')
        .single()

      if (updateError) {
        throw updateError
      }

      // Refresh licenses
      await fetchLicenses()

      return { success: true }
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to activate license'
      return { success: false, error: error.value }
    } finally {
      loading.value = false
    }
  }

  /**
   * Deactivate a license token
   */
  async function deactivateLicense(token: string) {
    try {
      loading.value = true
      error.value = null

      const { error: updateError } = await supabase
        .from('license_tokens')
        .update({
          status: 'inactive',
          device_id: null,
          activated_at: null,
        })
        .eq('token', token)
        .neq('status', 'disabled')
        .select('status')
        .single()

      if (updateError) {
        throw updateError
      }

      // Refresh licenses
      await fetchLicenses()

      return { success: true }
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to deactivate license'
      return { success: false, error: error.value }
    } finally {
      loading.value = false
    }
  }

  /**
   * Disable a license token (permanent deactivation)
   */
  async function disableLicense(token: string) {
    try {
      loading.value = true
      error.value = null

      const { error: updateError } = await supabase
        .from('license_tokens')
        .update({
          status: 'disabled',
          device_id: null,
          activated_at: null,
        })
        .eq('token', token)
        .neq('status', 'disabled')
        .select('status')
        .single()

      if (updateError) {
        throw updateError
      }

      // Refresh licenses
      await fetchLicenses()

      return { success: true }
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to disable license'
      return { success: false, error: error.value }
    } finally {
      loading.value = false
    }
  }

  /**
   * Create a new license token (UUID-based)
   */
  async function createLicense() {
    try {
      loading.value = true
      error.value = null

      // Generate UUID v4 token
      const token = crypto.randomUUID()

      const insertData = {
        token,
        status: 'inactive' as const,
      }

      const { data, error: insertError } = await supabase
        .from('license_tokens')
        .insert(insertData)
        .select()
        .single()

      if (insertError)
        throw new Error('License creation failed. Check admin access and database migrations.')

      // Refresh licenses
      await fetchLicenses()

      return { success: true, token, data }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to create license'
      error.value = errorMessage

      return { success: false, error: error.value }
    } finally {
      loading.value = false
    }
  }

  /**
   * Copy token to clipboard
   */
  async function copyTokenToClipboard(token: string) {
    try {
      await navigator.clipboard.writeText(token)
      return { success: true }
    } catch {
      return { success: false, error: 'Failed to copy token' }
    }
  }

  // Pagination functions
  function goToPage(page: number) {
    const maxPage = paginationInfo.value.totalPages
    if (page >= 1 && page <= maxPage) {
      currentPage.value = page
      // Scroll to top of table on mobile
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  function nextPage() {
    if (paginationInfo.value.hasNextPage) {
      goToPage(currentPage.value + 1)
    }
  }

  function prevPage() {
    if (paginationInfo.value.hasPrevPage) {
      goToPage(currentPage.value - 1)
    }
  }

  function setRowsPerPage(rows: 5 | 10 | 15) {
    rowsPerPage.value = rows
    // Reset to page 1 when changing rows per page
    currentPage.value = 1
  }

  // Reset to page 1 when filters change
  watch([() => filters.value.status, () => filters.value.search], () => {
    currentPage.value = 1
  })

  return {
    licenses,
    loading,
    error,
    filters,
    filteredLicenses,
    paginatedLicenses,
    paginationInfo,
    rowsPerPage,
    currentPage,
    stats,
    fetchLicenses,
    createLicense,
    activateLicense,
    deactivateLicense,
    disableLicense,
    copyTokenToClipboard,
    goToPage,
    nextPage,
    prevPage,
    setRowsPerPage,
  }
}
