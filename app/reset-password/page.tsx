'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'

// This page used to handle the link-based password-reset flow. Reset now
// happens entirely on /forgot-password via a 6-digit code (see that page) --
// this is only kept as a landing spot for already-sent link-based emails
// (and search engines/old bookmarks), so they land somewhere useful instead
// of a dead "invalid link" loop. Any recovery link Supabase still parses from
// the URL here establishes a session as a side effect of detectSessionInUrl,
// but the user still has to go through /forgot-password's code+password step
// -- this page performs no part of the reset itself.
export default function ResetPasswordRedirectPage() {
  const router = useRouter()

  useEffect(() => {
    router.replace('/forgot-password')
  }, [router])

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'white' }}>
      <Loader2 size={32} color="#e91e8c" className="animate-spin" />
    </div>
  )
}
