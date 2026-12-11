'use client'

import { useState } from 'react'
import { Eye, EyeOff, Check, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLanguage } from '@/lib/context/LanguageContext'
import PasswordField, { isPasswordValid } from './PasswordField'

interface ChangePasswordFormProps {
  email: string
  fullName?: string
}

export default function ChangePasswordForm({ email, fullName }: ChangePasswordFormProps) {
  const { t, isRTL } = useLanguage()
  const [currentPassword, setCurrentPassword] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const userInputs = [fullName, email, email.split('@')[0], 'tarzi'].filter(Boolean) as string[]

  const inputStyle: React.CSSProperties = {
    border: '1.5px solid #e8e8e8', background: '#fafafa',
    borderRadius: 12, paddingTop: 12, paddingBottom: 12, fontSize: 15,
    width: '100%', outline: 'none', boxSizing: 'border-box', color: '#1a1a1a',
    textAlign: isRTL ? 'right' : 'left',
    direction: isRTL ? 'rtl' : 'ltr',
    paddingLeft: isRTL ? 44 : 14,
    paddingRight: isRTL ? 14 : 44,
  }
  const onFocus = (e: React.FocusEvent<HTMLInputElement>) => { e.target.style.borderColor = '#e91e8c' }
  const onBlur = (e: React.FocusEvent<HTMLInputElement>) => { e.target.style.borderColor = '#e8e8e8' }
  const eyeButtonStyle: React.CSSProperties = {
    position: 'absolute', top: '50%', transform: 'translateY(-50%)',
    background: 'none', border: 'none', color: '#9e9e9e', cursor: 'pointer',
    ...(isRTL ? { left: 14 } : { right: 14 }),
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!currentPassword) { setError(t('change_password', 'err_current_required')); return }
    // Awaits the lazy-loaded zxcvbn dictionaries if not yet ready.
    if (!(await isPasswordValid(newPassword, confirmPassword, userInputs))) {
      setError(t('password_field', 'err_weak_score')); return
    }
    setSaving(true)
    try {
      const supabase = createClient()
      // Re-authenticate with the current password before allowing the
      // change -- Supabase has no standalone "verify current password"
      // call, so signing in again with the same email is the accepted
      // way to confirm it without a separate credential-check endpoint.
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password: currentPassword })
      if (signInError) {
        setError(t('change_password', 'err_current_incorrect'))
        setSaving(false)
        return
      }
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
      if (updateError) {
        const isWeakPassword = updateError.code === 'weak_password'
          || /password/i.test(updateError.message) && /weak|characters|should contain/i.test(updateError.message)
        setError(isWeakPassword ? t('password_field', 'err_weak_server') : updateError.message)
        setSaving(false)
        return
      }
      setSuccess(true)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch {
      setError(t('change_password', 'err_generic'))
    }
    setSaving(false)
  }

  if (success) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 12, padding: '16px 0' }}>
        <div style={{ width: 56, height: 56, borderRadius: 28, background: '#e8f5e9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Check size={28} color="#2e7d32" />
        </div>
        <p style={{ fontSize: 15, fontWeight: 700, color: '#1a1a1a' }}>{t('change_password', 'success_title')}</p>
        <p style={{ fontSize: 13, color: '#616161' }}>{t('change_password', 'success_sub')}</p>
        <button
          onClick={() => setSuccess(false)}
          style={{
            width: '100%', padding: '14px', borderRadius: 14, border: 'none', marginTop: 4,
            background: 'linear-gradient(135deg, #e91e8c, #f06292)', color: 'white',
            fontSize: 15, fontWeight: 700, cursor: 'pointer',
          }}
        >
          {t('change_password', 'done_btn')}
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && (
        <div style={{ background: '#fff5f5', border: '1px solid #fecaca', borderRadius: 10, padding: '12px 14px', color: '#dc2626', fontSize: 13, lineHeight: 1.5 }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label style={{ fontSize: 13, fontWeight: 600, color: '#3a3a3a', textAlign: isRTL ? 'right' : 'left' }}>
          {t('change_password', 'current_password')}
        </label>
        <div style={{ position: 'relative' }}>
          <input
            type={showCurrent ? 'text' : 'password'}
            placeholder={t('change_password', 'placeholder_current')}
            value={currentPassword}
            onChange={e => setCurrentPassword(e.target.value)}
            onFocus={onFocus} onBlur={onBlur}
            style={inputStyle} required autoComplete="current-password"
          />
          <button
            type="button"
            onClick={() => setShowCurrent(!showCurrent)}
            aria-label={showCurrent ? t('password_field', 'hide_password') : t('password_field', 'show_password')}
            style={eyeButtonStyle}
          >
            {showCurrent ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>

      <PasswordField
        password={newPassword}
        confirmPassword={confirmPassword}
        onPasswordChange={setNewPassword}
        onConfirmPasswordChange={setConfirmPassword}
        userInputs={userInputs}
        passwordLabel={t('change_password', 'new_password')}
      />

      <button type="submit" disabled={saving} style={{
        background: saving ? 'linear-gradient(135deg, #f48fb1, #f8bbd0)' : 'linear-gradient(135deg, #e91e8c, #f06292)',
        color: 'white', border: 'none', borderRadius: 14, padding: '14px 0',
        fontSize: 16, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        marginTop: 4, boxShadow: saving ? 'none' : '0 4px 16px rgba(233,30,140,0.3)',
      }}>
        {saving
          ? <><Loader2 size={18} className="animate-spin" /> {t('change_password', 'saving')}</>
          : t('change_password', 'save_btn')}
      </button>
    </form>
  )
}
