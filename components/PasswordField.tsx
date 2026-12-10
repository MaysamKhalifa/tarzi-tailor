'use client'

import { useEffect, useMemo, useState } from 'react'
import { Eye, EyeOff, Check, X } from 'lucide-react'
import { ZxcvbnFactory } from '@zxcvbn-ts/core'
import * as zxcvbnCommonPackage from '@zxcvbn-ts/language-common'
import * as zxcvbnEnPackage from '@zxcvbn-ts/language-en'
import { useLanguage } from '@/lib/context/LanguageContext'

let zxcvbnInstance: ZxcvbnFactory | null = null
function getZxcvbn() {
  if (!zxcvbnInstance) {
    zxcvbnInstance = new ZxcvbnFactory({
      dictionary: { ...zxcvbnCommonPackage.dictionary, ...zxcvbnEnPackage.dictionary },
      graphs: zxcvbnCommonPackage.adjacencyGraphs,
      translations: zxcvbnEnPackage.translations,
    })
  }
  return zxcvbnInstance
}

export function checkPasswordRequirements(password: string) {
  return {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^a-zA-Z0-9]/.test(password),
  }
}

// score: 0-4 (zxcvbn scale). 0-2 "weak" (blocked) -- zxcvbn's own docs treat
// score 2 ("somewhat guessable") as crackable by a throttled online attack
// within hours, not safe to accept -- 3 "fair", 4 "strong".
export function getPasswordStrength(password: string, userInputs: string[] = []) {
  if (!password) return { score: 0, label: 'weak' as const }
  const result = getZxcvbn().check(password, userInputs)
  const label = result.score <= 2 ? 'weak' : result.score === 3 ? 'fair' : 'strong'
  return { score: result.score, label: label as 'weak' | 'fair' | 'strong' }
}

export function isPasswordValid(password: string, confirmPassword: string, userInputs: string[] = []): boolean {
  const reqs = checkPasswordRequirements(password)
  if (!Object.values(reqs).every(Boolean)) return false
  if (password !== confirmPassword) return false
  return getPasswordStrength(password, userInputs).label !== 'weak'
}

interface PasswordFieldProps {
  password: string
  confirmPassword: string
  onPasswordChange: (v: string) => void
  onConfirmPasswordChange: (v: string) => void
  userInputs?: string[]
  onValidityChange?: (valid: boolean) => void
  passwordLabel?: string
  confirmLabel?: string
}

export default function PasswordField({
  password, confirmPassword, onPasswordChange, onConfirmPasswordChange,
  userInputs = [], onValidityChange, passwordLabel, confirmLabel,
}: PasswordFieldProps) {
  const { t, isRTL } = useLanguage()
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)

  const reqs = useMemo(() => checkPasswordRequirements(password), [password])
  const strength = useMemo(() => getPasswordStrength(password, userInputs), [password, userInputs])
  const valid = useMemo(
    () => isPasswordValid(password, confirmPassword, userInputs),
    [password, confirmPassword, userInputs]
  )

  useEffect(() => { onValidityChange?.(valid) }, [valid, onValidityChange])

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

  const strengthColor = strength.label === 'weak' ? '#d32f2f' : strength.label === 'fair' ? '#f9a825' : '#2e7d32'
  const strengthWidth = `${((strength.score + 1) / 5) * 100}%`
  const showMatch = confirmPassword.length > 0
  const matches = password === confirmPassword && password.length > 0

  const ChecklistItem = ({ met, label }: { met: boolean; label: string }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
      {met ? <Check size={13} color="#2e7d32" /> : <X size={13} color="#bdbdbd" />}
      <span style={{ color: met ? '#2e7d32' : '#9e9e9e' }}>{label}</span>
    </div>
  )

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label style={{ fontSize: 13, fontWeight: 600, color: '#3a3a3a', textAlign: isRTL ? 'right' : 'left' }}>
          {passwordLabel ?? t('password_field', 'password')}
        </label>
        <div style={{ position: 'relative' }}>
          <input
            type={showPassword ? 'text' : 'password'}
            placeholder={t('password_field', 'placeholder_password')}
            value={password}
            onChange={e => onPasswordChange(e.target.value)}
            onFocus={onFocus} onBlur={onBlur}
            style={inputStyle} required autoComplete="new-password"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? t('password_field', 'hide_password') : t('password_field', 'show_password')}
            style={eyeButtonStyle}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>

        {password.length > 0 && (
          <div style={{ marginTop: 2 }}>
            <div style={{ width: '100%', height: 6, borderRadius: 3, overflow: 'hidden', background: '#eeeeee' }}>
              <div style={{ height: '100%', borderRadius: 3, width: strengthWidth, background: strengthColor, transition: 'width 0.2s' }} />
            </div>
            <p style={{ fontSize: 11, fontWeight: 700, color: strengthColor, margin: '3px 0 0', textAlign: isRTL ? 'right' : 'left' }}>
              {t('password_field', `strength_${strength.label}`)}
            </p>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 12, rowGap: 4, marginTop: 2 }}>
          <ChecklistItem met={reqs.length} label={t('password_field', 'req_length')} />
          <ChecklistItem met={reqs.upper} label={t('password_field', 'req_upper')} />
          <ChecklistItem met={reqs.lower} label={t('password_field', 'req_lower')} />
          <ChecklistItem met={reqs.number} label={t('password_field', 'req_number')} />
          <ChecklistItem met={reqs.symbol} label={t('password_field', 'req_symbol')} />
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label style={{ fontSize: 13, fontWeight: 600, color: '#3a3a3a', textAlign: isRTL ? 'right' : 'left' }}>
          {confirmLabel ?? t('password_field', 'confirm_password')}
        </label>
        <div style={{ position: 'relative' }}>
          <input
            type={showConfirm ? 'text' : 'password'}
            placeholder={t('password_field', 'placeholder_confirm')}
            value={confirmPassword}
            onChange={e => onConfirmPasswordChange(e.target.value)}
            onFocus={onFocus} onBlur={onBlur}
            style={inputStyle} required autoComplete="new-password"
          />
          <button
            type="button"
            onClick={() => setShowConfirm(!showConfirm)}
            aria-label={showConfirm ? t('password_field', 'hide_password') : t('password_field', 'show_password')}
            style={eyeButtonStyle}
          >
            {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {showMatch && (
          <div style={{ marginTop: 2 }}>
            <ChecklistItem met={matches} label={t('password_field', matches ? 'match' : 'no_match')} />
          </div>
        )}
      </div>
    </>
  )
}
