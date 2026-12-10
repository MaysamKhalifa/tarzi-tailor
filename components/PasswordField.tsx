'use client'

import { useEffect, useMemo, useState } from 'react'
import { Eye, EyeOff, Check, X } from 'lucide-react'
import type { ZxcvbnFactory as ZxcvbnFactoryType } from '@zxcvbn-ts/core'
import { useLanguage } from '@/lib/context/LanguageContext'

export function checkPasswordRequirements(password: string) {
  return {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^a-zA-Z0-9]/.test(password),
  }
}

// The zxcvbn-ts engine + English dictionaries are ~800KB and only needed on
// password pages, so they're dynamically imported instead of bundled with
// the page itself -- this starts loading right after mount (see the
// useEffect below) rather than blocking the page's initial JS.
// Of language-en's dictionary we only pull commonWords/firstnames/lastnames
// (skipping the deep-import paths below is what gets us that saving --
// importing the package's public barrel re-bundles everything it combines,
// including wikipedia-en and wordSequences, which the dictionary-compression
// of @zxcvbn-ts/language-en's own index.mjs doesn't let us tree-shake). The
// wikipedia/wordSequences dictionaries add real weight for low marginal
// value here (identity-based passwords are already caught by passing the
// user's own name/email as userInputs below, at zero bundle cost), and
// result.feedback (which needs `translations`) is never read, so that's
// skipped too. These are undocumented subpaths of the package rather than
// its public API, so a future @zxcvbn-ts/language-en upgrade could move or
// rename them -- if a build ever fails to resolve one of these imports,
// check the package's dist/ layout and update the paths here.
let zxcvbnPromise: Promise<InstanceType<typeof ZxcvbnFactoryType>> | null = null
function loadZxcvbn() {
  if (!zxcvbnPromise) {
    zxcvbnPromise = (async () => {
      const [
        { ZxcvbnFactory },
        common,
        { default: commonWordsEn },
        { default: firstnamesEn },
        { default: lastnamesEn },
      ] = await Promise.all([
        import('@zxcvbn-ts/core'),
        import('@zxcvbn-ts/language-common'),
        import('@zxcvbn-ts/language-en/dist/commonWords.json.mjs'),
        import('@zxcvbn-ts/language-en/dist/firstnames.json.mjs'),
        import('@zxcvbn-ts/language-en/dist/lastnames.json.mjs'),
      ])
      return new ZxcvbnFactory({
        dictionary: {
          ...common.dictionary,
          'commonWords-en': commonWordsEn,
          'firstnames-en': firstnamesEn,
          'lastnames-en': lastnamesEn,
        },
        graphs: common.adjacencyGraphs,
      })
    })()
  }
  return zxcvbnPromise
}

// score: 0-4 (zxcvbn scale). 0-2 "weak" (blocked) -- zxcvbn's own docs treat
// score 2 ("somewhat guessable") as crackable by a throttled online attack
// within hours, not safe to accept -- 3 "fair", 4 "strong".
export async function getPasswordStrength(password: string, userInputs: string[] = []) {
  if (!password) return { score: 0, label: 'weak' as const }
  const zxcvbn = await loadZxcvbn()
  const result = zxcvbn.check(password, userInputs)
  const label = result.score <= 2 ? 'weak' : result.score === 3 ? 'fair' : 'strong'
  return { score: result.score, label: label as 'weak' | 'fair' | 'strong' }
}

export async function isPasswordValid(password: string, confirmPassword: string, userInputs: string[] = []): Promise<boolean> {
  const reqs = checkPasswordRequirements(password)
  if (!Object.values(reqs).every(Boolean)) return false
  if (password !== confirmPassword) return false
  const strength = await getPasswordStrength(password, userInputs)
  return strength.label !== 'weak'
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
  const [zxcvbnReady, setZxcvbnReady] = useState(false)
  const [strength, setStrength] = useState<{ score: number; label: 'weak' | 'fair' | 'strong' }>({ score: 0, label: 'weak' })

  const reqs = useMemo(() => checkPasswordRequirements(password), [password])

  useEffect(() => {
    let cancelled = false
    loadZxcvbn().then(() => { if (!cancelled) setZxcvbnReady(true) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!zxcvbnReady) return
    let cancelled = false
    getPasswordStrength(password, userInputs).then(s => { if (!cancelled) setStrength(s) })
    return () => { cancelled = true }
  }, [zxcvbnReady, password, userInputs])

  useEffect(() => {
    let cancelled = false
    isPasswordValid(password, confirmPassword, userInputs).then(v => { if (!cancelled) onValidityChange?.(v) })
    return () => { cancelled = true }
  }, [password, confirmPassword, userInputs, onValidityChange])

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

  const checking = !zxcvbnReady && password.length > 0
  const strengthColor = checking ? '#bdbdbd' : strength.label === 'weak' ? '#d32f2f' : strength.label === 'fair' ? '#f9a825' : '#2e7d32'
  const strengthWidth = checking ? '20%' : `${((strength.score + 1) / 5) * 100}%`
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
              {checking ? t('password_field', 'strength_checking') : t('password_field', `strength_${strength.label}`)}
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
