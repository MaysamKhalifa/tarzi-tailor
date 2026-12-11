'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Loader2, CheckCircle, XCircle, ShieldCheck } from 'lucide-react'
import { useLanguage } from '@/lib/context/LanguageContext'
import PasswordField, { isPasswordValid } from '@/components/PasswordField'
import { usePageTitle } from '@/lib/hooks/usePageTitle'

// Link-based reset via Supabase's token_hash method (not PKCE/implicit):
// the email link is {{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery,
// verified statelessly server-side -- unlike PKCE (which needs the
// code-verifier saved in the SAME browser that requested the reset) or
// implicit/detectSessionInUrl (which silently auto-verifies on ANY page
// load), this works in any browser/device and verifies ONLY when the user
// explicitly clicks Continue below -- not automatically on page load, so an
// email-scanning bot visiting the link first can't burn the one-time token
// before the real user clicks it. Mirrors the pattern already used for
// signup confirmation in app/auth/callback/page.tsx.
type Status = 'loading' | 'awaiting_continue' | 'verifying' | 'ready' | 'success' | 'invalid'

export default function ResetPasswordPage() {
  const router = useRouter()
  const { t, isRTL } = useLanguage()
  usePageTitle(t('reset_password', 'title'))
  const [status, setStatus] = useState<Status>('loading')
  const [tokenHash, setTokenHash] = useState('')
  const [verifyError, setVerifyError] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [userEmail, setUserEmail] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const hash = params.get('token_hash')
    const type = params.get('type')
    if (hash && type === 'recovery') {
      setTokenHash(hash)
      setStatus('awaiting_continue')
    } else {
      setStatus('invalid')
    }
  }, [])

  const handleContinue = async () => {
    setStatus('verifying')
    setVerifyError('')
    try {
      const supabase = createClient()
      const { error: err } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash })
      if (err) {
        console.error('[reset-password] verifyOtp failed:', err.status, err.message)
        setVerifyError(err.message)
        setStatus('invalid')
        return
      }
      // Pass the now-authenticated user's own email to the strength meter so
      // identity-based passwords (e.g. "Tarzi-" + their email) score low.
      const { data: userData } = await supabase.auth.getUser()
      if (userData.user?.email) setUserEmail(userData.user.email)
      setStatus('ready')
    } catch (err) {
      console.error('[reset-password] Unexpected error verifying link:', err)
      setStatus('invalid')
    }
  }


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!password || !confirmPassword) { setError(t('reset_password', 'err_required')); return }
    // Validate here (not a state value fed by a child useEffect, which can
    // lag a fast type-then-submit sequence) -- this awaits the lazy-loaded
    // zxcvbn dictionaries if they haven't finished loading yet, so submit
    // is blocked until the full strength check has actually run.
    const userInputs = [userEmail, userEmail.split('@')[0], 'tarzi'].filter(Boolean)
    if (!(await isPasswordValid(password, confirmPassword, userInputs))) {
      setError(t('password_field', 'err_weak_score')); return
    }
    setSaving(true)

    try {
      const supabase = createClient()
      const { error: err } = await supabase.auth.updateUser({ password })
      if (err) {
        console.error('[reset-password] updateUser failed:', err.status, err.message)
        const isWeakPassword = err.code === 'weak_password'
          || /password/i.test(err.message) && /weak|characters|should contain/i.test(err.message)
        setError(isWeakPassword ? t('password_field', 'err_weak_server') : err.message)
        setSaving(false)
        return
      }
      setStatus('success')
      setTimeout(() => router.replace('/home'), 1500)
    } catch (err) {
      console.error('[reset-password] Unexpected error:', err)
      setError(t('reset_password', 'err_required'))
      setSaving(false)
    }
  }

  if (status === 'loading') {
    return (
      <div style={{ minHeight: '100dvh', maxWidth: 430, margin: '0 auto', background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Loader2 size={40} color="#e91e8c" className="animate-spin" />
      </div>
    )
  }

  if (status === 'invalid') {
    return (
      <div dir={isRTL ? 'rtl' : 'ltr'} style={{ minHeight: '100dvh', maxWidth: 430, margin: '0 auto', background: 'white', display: 'flex', flexDirection: 'column' }}>
        <div style={{ background: 'linear-gradient(135deg, #e91e8c, #f06292)', height: 6 }} />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 32px', textAlign: 'center' }}>
          <div style={{ width: 88, height: 88, borderRadius: 24, background: '#fff0f0', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24 }}>
            <XCircle size={40} color="#d32f2f" />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: '#1a1a1a', margin: '0 0 12px' }}>{t('reset_password', 'invalid_title')}</h2>
          <p style={{ fontSize: 14, color: '#616161', lineHeight: 1.7, margin: '0 0 28px' }}>{verifyError || t('reset_password', 'invalid_sub')}</p>
          <Link href="/forgot-password" style={{
            width: '100%', padding: '14px', borderRadius: 14, border: 'none',
            background: 'linear-gradient(135deg, #e91e8c, #f06292)', color: 'white',
            fontSize: 15, fontWeight: 700, textDecoration: 'none', display: 'block',
          }}>
            {t('reset_password', 'send_new_link')}
          </Link>
        </div>
      </div>
    )
  }

  if (status === 'awaiting_continue' || status === 'verifying') {
    return (
      <div dir={isRTL ? 'rtl' : 'ltr'} style={{ minHeight: '100dvh', maxWidth: 430, margin: '0 auto', background: 'white', display: 'flex', flexDirection: 'column' }}>
        <div style={{ background: 'linear-gradient(135deg, #e91e8c, #f06292)', height: 6 }} />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 32px', textAlign: 'center' }}>
          <div style={{
            width: 88, height: 88, borderRadius: 24,
            background: 'linear-gradient(135deg, #fce4ec, #f8bbd0)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24,
          }}>
            <ShieldCheck size={40} color="#e91e8c" />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: '#1a1a1a', margin: '0 0 12px' }}>{t('reset_password', 'link_title')}</h2>
          <p style={{ fontSize: 14, color: '#616161', lineHeight: 1.7, margin: '0 0 28px' }}>{t('reset_password', 'link_subtitle')}</p>
          <button onClick={handleContinue} disabled={status === 'verifying'} style={{
            width: '100%', padding: '14px', borderRadius: 14, border: 'none',
            background: status === 'verifying' ? 'linear-gradient(135deg, #f48fb1, #f8bbd0)' : 'linear-gradient(135deg, #e91e8c, #f06292)',
            color: 'white', fontSize: 15, fontWeight: 700, cursor: status === 'verifying' ? 'not-allowed' : 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
          }}>
            {status === 'verifying'
              ? <><Loader2 size={16} className="animate-spin" /> {t('reset_password', 'verifying')}</>
              : t('reset_password', 'continue_btn')}
          </button>
        </div>
      </div>
    )
  }

  if (status === 'success') {
    return (
      <div dir={isRTL ? 'rtl' : 'ltr'} style={{ minHeight: '100dvh', maxWidth: 430, margin: '0 auto', background: 'white', display: 'flex', flexDirection: 'column' }}>
        <div style={{ background: 'linear-gradient(135deg, #e91e8c, #f06292)', height: 6 }} />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 32px', textAlign: 'center' }}>
          <div style={{ width: 88, height: 88, borderRadius: 24, background: '#e8f5e9', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24 }}>
            <CheckCircle size={40} color="#2e7d32" />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: '#1a1a1a', margin: '0 0 12px' }}>{t('reset_password', 'success_title')}</h2>
          <p style={{ fontSize: 14, color: '#616161', lineHeight: 1.7 }}>{t('reset_password', 'success_sub')}</p>
        </div>
      </div>
    )
  }

  // status === 'ready' -- the password form
  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} style={{ minHeight: '100dvh', background: '#f7f7f7', display: 'flex', flexDirection: 'column', maxWidth: 430, margin: '0 auto' }}>
      <div style={{
        background: 'linear-gradient(135deg, #e91e8c 0%, #f06292 100%)',
        paddingTop: 64, paddingBottom: 44, paddingLeft: 24, paddingRight: 24,
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12,
      }}>
        <div style={{
          width: 72, height: 72, background: 'rgba(255,255,255,0.2)',
          borderRadius: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 36,
        }}>🔑</div>
        <h1 style={{ fontSize: 26, fontWeight: 800, color: 'white', margin: 0, textAlign: 'center' }}>
          {t('reset_password', 'title')}
        </h1>
        <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.85)', margin: 0, textAlign: 'center' }}>
          {t('reset_password', 'subtitle')}
        </p>
      </div>

      <div style={{
        flex: 1, background: 'white', borderRadius: '24px 24px 0 0',
        marginTop: -20, padding: '32px 24px 48px',
        display: 'flex', flexDirection: 'column', gap: 20,
      }}>
        {error && (
          <div style={{ background: '#fff5f5', border: '1px solid #fecaca', borderRadius: 10, padding: '12px 14px', color: '#dc2626', fontSize: 13, lineHeight: 1.5 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <PasswordField
            password={password}
            confirmPassword={confirmPassword}
            onPasswordChange={setPassword}
            onConfirmPasswordChange={setConfirmPassword}
            userInputs={[userEmail, userEmail.split('@')[0], 'tarzi'].filter(Boolean)}
          />

          <button type="submit" disabled={saving} style={{
            background: saving ? 'linear-gradient(135deg, #f48fb1, #f8bbd0)' : 'linear-gradient(135deg, #e91e8c, #f06292)',
            color: 'white', border: 'none', borderRadius: 14, padding: '14px 0',
            fontSize: 16, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            marginTop: 4, boxShadow: saving ? 'none' : '0 4px 16px rgba(233,30,140,0.3)',
          }}>
            {saving
              ? <><Loader2 size={18} className="animate-spin" /> {t('reset_password', 'saving')}</>
              : t('reset_password', 'btn')}
          </button>
        </form>
      </div>
    </div>
  )
}
