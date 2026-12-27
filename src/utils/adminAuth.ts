import type { User } from '@supabase/supabase-js'

// UI guard only. Database policies independently enforce the same server-managed claim.
export function isAdminUser(user: User | null): boolean {
  return user?.app_metadata?.role === 'admin'
}
