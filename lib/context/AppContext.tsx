'use client'

import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import type { User } from '@supabase/supabase-js'
import type { Profile } from '@/types/database'

// Set (as a timestamp) while a password-recovery session is active (from the
// "forgot password" email link) and cleared once the user actually sets a
// new password on /reset-password, signs out, or the flag goes stale. While
// set, the user is bounced back to /reset-password from any other APP page
// -- a recovery session is a real, valid session, so without this guard the
// user could skip straight past the "set new password" screen and use the
// rest of the app on the strength of a one-time recovery link alone.
//
// It expires after RECOVERY_FLAG_MAX_AGE_MS so an earlier, abandoned recovery
// attempt in the same browser tab can't permanently trap later navigation.
// /login and /forgot-password are always reachable regardless of the flag --
// only /reset-password itself is the mandatory stop.
const RECOVERY_FLAG_KEY = 'tarzi_pending_recovery'
const RECOVERY_FLAG_MAX_AGE_MS = 30 * 60 * 1000 // 30 minutes
const RECOVERY_ALWAYS_ALLOWED_PATHS = ['/reset-password', '/login', '/forgot-password']

function isRecoveryFlagActive(): boolean {
  const raw = sessionStorage.getItem(RECOVERY_FLAG_KEY)
  if (!raw) return false
  const setAt = Number(raw)
  if (!setAt || Date.now() - setAt > RECOVERY_FLAG_MAX_AGE_MS) {
    sessionStorage.removeItem(RECOVERY_FLAG_KEY)
    return false
  }
  return true
}

interface AppContextType {
  user: User | null
  profile: Profile | null
  loading: boolean
  refreshProfile: () => Promise<void>
}

const AppContext = createContext<AppContextType>({
  user: null,
  profile: null,
  loading: true,
  refreshProfile: async () => {},
})

export function AppProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchProfile = async (userId: string) => {
    const supabase = createClient()
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).single()
    setProfile(data || null)
  }

  const refreshProfile = async () => {
    if (user) await fetchProfile(user.id)
  }

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      if (session?.user) fetchProfile(session.user.id).finally(() => setLoading(false))
      else setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      // A password-recovery link establishes a real, valid session via
      // detectSessionInUrl regardless of which page it actually lands on
      // (Supabase's redirect-URL handling can route it somewhere other
      // than /reset-password) — catch it globally here rather than relying
      // on any single page to notice.
      if (event === 'PASSWORD_RECOVERY') {
        sessionStorage.setItem(RECOVERY_FLAG_KEY, String(Date.now()))
        router.replace('/reset-password')
      }
      if (event === 'SIGNED_OUT') {
        sessionStorage.removeItem(RECOVERY_FLAG_KEY)
      }
      setUser(session?.user ?? null)
      if (session?.user) fetchProfile(session.user.id)
      else setProfile(null)
    })

    return () => subscription.unsubscribe()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Keep enforcing the recovery flag across navigation -- a recovery session
  // doesn't stop being valid just because the user clicked somewhere else.
  // Login/forgot-password stay reachable regardless, and the flag expires so
  // an abandoned recovery attempt can't trap navigation indefinitely.
  useEffect(() => {
    if (RECOVERY_ALWAYS_ALLOWED_PATHS.includes(pathname)) return
    if (isRecoveryFlagActive()) {
      router.replace('/reset-password')
    }
  }, [pathname, router])

  return (
    <AppContext.Provider value={{ user, profile, loading, refreshProfile }}>
      {children}
    </AppContext.Provider>
  )
}

export const useApp = () => useContext(AppContext)
