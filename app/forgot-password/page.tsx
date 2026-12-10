'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Loader2, Mail, CheckCircle, ShieldCheck, Eye, EyeOff } from 'lucide-react'
import { useLanguage } from '@/lib/context/LanguageContext'

type Step = 'email' | 'verify' | 'success'

const RESEND_COOLDOWN_SECONDS = 30

export default function ForgotPasswordPage() {
  const router = useRouter()
  const { t, isRTL } = useLanguage()
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')

  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)

  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [verifyError, setVerifyError] = useState<string | null>(null)
  const [resending, setResending] = useState(false)
  const [resent, setResent] = useState(false)
  const [resendError, setResendError] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    return () => { if (cooldownRef.current) clearInterval(cooldownRef.current) }
  }, [])

  const startCooldown = () => {
    setCooldown(RESEND_COOLDOWN_SECONDS)
    if (cooldownRef.current) clearInterval(cooldownRef.current)
    cooldownRef.current = setInterval(() => {
      setCooldown(c => {
        if (c <= 1) {
          if (cooldownRef.current) clearInterval(cooldownRef.current)
          return 0
        }
        return c - 1
      })
    }, 1000)
  }

  const inputStyle: React.CSSProperties = {
    border: '1.5px solid #e8e8e8', background: '#fafafa',
    borderRadius: 12, padding: '12px 14px', fontSize: 15,
    width: '100%', outline: 'none', boxSizing: 'border-box', color: '#1a1a1a',
    textAlign: isRTL ? 'right' : 'left',
    direction: isRTL ? 'rtl' : 'ltr',
  }
  const onFocus = (e: React.FocusEvent<HTMLInputElement>) => { e.target.style.borderColor = '#e91e8c' }
  const onBlur  = (e: React.FocusEvent<HTMLInputElement>) => { e.target.style.borderColor = '#e8e8e8' }

  const sendCode = async (targetEmail: string) => {
    const supabase = createClient()
    return supabase.auth.resetPasswordForEmail(targetEmail)
  }

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault()
    setSendError(null)
    if (!email.trim()) { setSendError(t('forgot_password', 'err_required')); return }
    setSending(true)
    const { error: err } = await sendCode(email.trim().toLowerCase())
    setSending(false)
    if (err) {
      console.error('[forgot-password] resetPasswordForEmail failed:', err.status, err.message)
      setSendError(err.message || t('forgot_password', 'err_generic'))
      return
    }
    setStep('verify')
    startCooldown()
  }

  const handleResend = async () => {
    if (cooldown > 0 || resending) return
    setResending(true)
    setResendError(null)
    setResent(false)
    const { error: err } = await sendCode(email.trim().toLowerCase())
    setResending(false)
    if (err) {
      console.error('[forgot-password] resend failed:', err.status, err.message)
      setResendError(err.message || t('forgot_password', 'err_generic'))
    } else {
      setResent(true)
      startCooldown()
    }
  }

  const handleVerifyAndReset = async (e: React.FormEvent) => {
    e.preventDefault()
    if (code.trim().length !== 6) { setVerifyError(t('forgot_password', 'err_code_length')); return }
    if (!password || !confirmPassword) { setVerifyError(t('forgot_password', 'err_password_required')); return }
    if (password.length < 8) { setVerifyError(t('forgot_password', 'err_password_length')); return }
    if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z0-9])/.test(password)) { setVerifyError(t('forgot_password', 'err_password_weak')); return }
    if (password !== confirmPassword) { setVerifyError(t('forgot_password', 'err_password_match')); return }

    setVerifying(true)
    setVerifyError(null)
    try {
      const supabase = createClient()
      const { error: verifyErr } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: code.trim(),
        type: 'recovery',
      })
      if (verifyErr) {
        console.error('[forgot-password] verifyOtp failed:', verifyErr.status, verifyErr.message)
        setVerifyError(verifyErr.message)
        setVerifying(false)
        return
      }
      const { error: updateErr } = await supabase.auth.updateUser({ password })
      if (updateErr) {
        console.error('[forgot-password] updateUser failed:', updateErr.status, updateErr.message)
        setVerifyError(updateErr.message)
        setVerifying(false)
        return
      }
      setStep('success')
      setTimeout(() => router.replace('/home'), 1500)
    } catch (err) {
      console.error('[forgot-password] Unexpected error verifying/resetting:', err)
      setVerifyError(t('forgot_password', 'err_generic'))
      setVerifying(false)
    }
  }

  if (step === 'success') {
    return (
      <div dir={isRTL ? 'rtl' : 'ltr'} style={{ minHeight: '100dvh', maxWidth: 430, margin: '0 auto', background: 'white', display: 'flex', flexDirection: 'column' }}>
        <div style={{ background: 'linear-gradient(135deg, #e91e8c, #f06292)', height: 6 }} />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 32px', textAlign: 'center' }}>
          <div style={{ width: 88, height: 88, borderRadius: 24, background: '#e8f5e9', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24 }}>
            <CheckCircle size={40} color="#2e7d32" />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: '#1a1a1a', margin: '0 0 12px' }}>{t('forgot_password', 'success_title')}</h2>
          <p style={{ fontSize: 14, color: '#616161', lineHeight: 1.7 }}>{t('forgot_password', 'success_sub')}</p>
        </div>
      </div>
    )
  }

  if (step === 'verify') {
    return (
      <div dir={isRTL ? 'rtl' : 'ltr'} style={{ minHeight: '100dvh', maxWidth: 430, margin: '0 auto', background: 'white', display: 'flex', flexDirection: 'column' }}>
        <div style={{ background: 'linear-gradient(135deg, #e91e8c, #f06292)', height: 6 }} />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '40px 32px 32px', textAlign: 'center' }}>
          <div style={{ width: 88, height: 88, borderRadius: 24, background: 'linear-gradient(135deg, #fce4ec, #f8bbd0)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24 }}>
            <Mail size={40} color="#e91e8c" />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: '#1a1a1a', margin: '0 0 12px' }}>
            {t('forgot_password', 'sent_title')}
          </h2>
          <p style={{ fontSize: 14, color: '#616161', lineHeight: 1.7, margin: '0 0 4px' }}>
            {t('forgot_password', 'sent_sub')} <strong>{email}</strong>
          </p>
          <p style={{ fontSize: 13, color: '#9e9e9e', lineHeight: 1.6, margin: '0 0 24px' }}>
            {t('forgot_password', 'sent_check')}
          </p>

          <form onSubmit={handleVerifyAndReset} style={{ width: '100%', textAlign: isRTL ? 'right' : 'left' }}>
            <label style={{ fontSize: 13, fontWeight: 600, color: '#555', display: 'block', marginBottom: 6 }}>
              {t('forgot_password', 'code_label')}
            </label>
            <div style={{ position: 'relative', marginBottom: 14 }}>
              <input
                type="text" inputMode="numeric" maxLength={6} value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder={t('forgot_password', 'code_placeholder')}
                style={{
                  width: '100%', padding: '14px 14px 14px 44px', borderRadius: 14,
                  border: '1.5px solid #e8e8e8', background: '#fafafa', fontSize: 16,
                  textAlign: 'center', letterSpacing: 6, fontWeight: 700, outline: 'none',
                  boxSizing: 'border-box',
                }}
                onFocus={e => e.target.style.borderColor = '#e91e8c'} onBlur={e => e.target.style.borderColor = '#e8e8e8'}
              />
              <ShieldCheck size={18} color="#9e9e9e" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }} />
            </div>

            <label style={{ fontSize: 13, fontWeight: 600, color: '#555', display: 'block', marginBottom: 6 }}>
              {t('forgot_password', 'new_password')}
            </label>
            <div style={{ position: 'relative', marginBottom: 4 }}>
              <input type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
                placeholder={t('forgot_password', 'placeholder_password')}
                style={{ ...inputStyle, paddingRight: 44 }} onFocus={onFocus} onBlur={onBlur} />
              <button type="button" onClick={() => setShowPassword(!showPassword)}
                style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#9e9e9e', cursor: 'pointer' }}>
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <p style={{ fontSize: 11, color: '#9e9e9e', margin: '0 0 14px' }}>{t('forgot_password', 'password_hint')}</p>

            <label style={{ fontSize: 13, fontWeight: 600, color: '#555', display: 'block', marginBottom: 6 }}>
              {t('forgot_password', 'confirm_password')}
            </label>
            <input type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)}
              placeholder={t('forgot_password', 'placeholder_confirm')}
              style={{ ...inputStyle, marginBottom: 14 }} onFocus={onFocus} onBlur={onBlur} />

            {verifyError && (
              <div style={{ width: '100%', background: '#fff5f5', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 14px', marginBottom: 14, color: '#dc2626', fontSize: 13, boxSizing: 'border-box' }}>
                {verifyError}
              </div>
            )}

            <button type="submit" disabled={verifying}
              style={{
                width: '100%', padding: '14px', borderRadius: 14, border: 'none',
                background: verifying ? 'linear-gradient(135deg, #f48fb1, #f8bbd0)' : 'linear-gradient(135deg, #e91e8c, #f06292)',
                color: 'white', fontSize: 15, fontWeight: 700, cursor: verifying ? 'not-allowed' : 'pointer',
                marginBottom: 14,
              }}>
              {verifying ? t('forgot_password', 'verifying') : t('forgot_password', 'verify_btn')}
            </button>
          </form>

          {resent && (
            <div style={{ width: '100%', background: '#e8f5e9', borderRadius: 10, padding: '10px 14px', color: '#2e7d32', fontSize: 13, fontWeight: 600, marginBottom: 14, boxSizing: 'border-box' }}>
              {t('forgot_password', 'resent')}
            </div>
          )}
          {resendError && (
            <div style={{ width: '100%', background: '#fff5f5', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 14px', marginBottom: 14, color: '#dc2626', fontSize: 13, boxSizing: 'border-box' }}>
              {resendError}
            </div>
          )}

          <button onClick={handleResend} disabled={resending || cooldown > 0}
            style={{
              width: '100%', padding: '14px', borderRadius: 14, border: 'none', marginBottom: 14,
              background: '#fce4ec', color: '#e91e8c',
              fontSize: 15, fontWeight: 700, cursor: (resending || cooldown > 0) ? 'not-allowed' : 'pointer',
              opacity: cooldown > 0 ? 0.6 : 1,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}>
            {resending
              ? <><Loader2 size={16} className="animate-spin" /> {t('forgot_password', 'resending')}</>
              : cooldown > 0
              ? t('forgot_password', 'resend_in').replace('{n}', String(cooldown))
              : t('forgot_password', 'resend_btn')}
          </button>

          <Link href="/login" style={{ background: 'none', border: 'none', color: '#9e9e9e', fontSize: 14, textDecoration: 'none' }}>
            {t('forgot_password', 'back_login')}
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      style={{ minHeight: '100dvh', background: '#f7f7f7', display: 'flex', flexDirection: 'column', maxWidth: 430, margin: '0 auto' }}
    >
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
          {t('forgot_password', 'title')}
        </h1>
        <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.85)', margin: 0, textAlign: 'center' }}>
          {t('forgot_password', 'subtitle')}
        </p>
      </div>

      <div style={{
        flex: 1, background: 'white', borderRadius: '24px 24px 0 0',
        marginTop: -20, padding: '32px 24px 48px',
        display: 'flex', flexDirection: 'column', gap: 20,
      }}>
        {sendError && (
          <div style={{ background: '#fff5f5', border: '1px solid #fecaca', borderRadius: 10, padding: '12px 14px', color: '#dc2626', fontSize: 13, lineHeight: 1.5 }}>
            {sendError}
          </div>
        )}

        <form onSubmit={handleSendCode} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: 13, fontWeight: 600, color: '#3a3a3a', textAlign: isRTL ? 'right' : 'left' }}>
              {t('forgot_password', 'email')}
            </label>
            <input type="email" placeholder="your@email.com" value={email}
              onChange={e => setEmail(e.target.value)} onFocus={onFocus} onBlur={onBlur}
              style={inputStyle} required autoComplete="email" />
          </div>

          <button type="submit" disabled={sending} style={{
            background: sending ? 'linear-gradient(135deg, #f48fb1, #f8bbd0)' : 'linear-gradient(135deg, #e91e8c, #f06292)',
            color: 'white', border: 'none', borderRadius: 14, padding: '14px 0',
            fontSize: 16, fontWeight: 700, cursor: sending ? 'not-allowed' : 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            marginTop: 4, boxShadow: sending ? 'none' : '0 4px 16px rgba(233,30,140,0.3)',
          }}>
            {sending
              ? <><Loader2 size={18} className="animate-spin" /> {t('forgot_password', 'sending')}</>
              : t('forgot_password', 'send_btn')}
          </button>
        </form>

        <div style={{ textAlign: 'center', paddingTop: 8, borderTop: '1px solid #f5f5f5' }}>
          <Link href="/login" style={{ color: '#e91e8c', fontWeight: 700, textDecoration: 'none', fontSize: 14 }}>
            {t('forgot_password', 'back_login')}
          </Link>
        </div>
      </div>
    </div>
  )
}
