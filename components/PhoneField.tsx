'use client'

import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '@/lib/context/LanguageContext'

export interface Country {
  code: string
  dial: string
  flag: string
  name: string
}

// UAE first (the default) and the GCC, then the expat communities Dubai's
// customers/tailors most commonly come from -- not an exhaustive country list.
export const COUNTRIES: Country[] = [
  { code: 'AE', dial: '+971', flag: '🇦🇪', name: 'UAE' },
  { code: 'SA', dial: '+966', flag: '🇸🇦', name: 'Saudi Arabia' },
  { code: 'QA', dial: '+974', flag: '🇶🇦', name: 'Qatar' },
  { code: 'KW', dial: '+965', flag: '🇰🇼', name: 'Kuwait' },
  { code: 'BH', dial: '+973', flag: '🇧🇭', name: 'Bahrain' },
  { code: 'OM', dial: '+968', flag: '🇴🇲', name: 'Oman' },
  { code: 'EG', dial: '+20', flag: '🇪🇬', name: 'Egypt' },
  { code: 'PK', dial: '+92', flag: '🇵🇰', name: 'Pakistan' },
  { code: 'IN', dial: '+91', flag: '🇮🇳', name: 'India' },
  { code: 'PH', dial: '+63', flag: '🇵🇭', name: 'Philippines' },
  { code: 'GB', dial: '+44', flag: '🇬🇧', name: 'UK' },
  { code: 'US', dial: '+1', flag: '🇺🇸', name: 'US' },
]

const DEFAULT_COUNTRY = COUNTRIES[0]

function findCountryByDial(dial: string): Country {
  return COUNTRIES.find(c => c.dial === dial) || DEFAULT_COUNTRY
}

function findCountryForE164(value: string): { country: Country; local: string } | null {
  const sorted = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length)
  for (const c of sorted) {
    if (value.startsWith(c.dial)) return { country: c, local: value.slice(c.dial.length) }
  }
  return null
}

function toNationalDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  return digits.startsWith('0') ? digits.slice(1) : digits
}

export function normalizePhone(rawLocal: string, dial: string): string {
  const national = toNationalDigits(rawLocal)
  return national ? `${dial}${national}` : ''
}

export function isValidUAEMobile(e164: string): boolean {
  return /^\+9715\d{8}$/.test(e164)
}

export function isPhoneValid(e164: string, dial: string): boolean {
  if (!e164 || e164 === dial) return false
  if (dial === '+971') return isValidUAEMobile(e164)
  const national = e164.slice(dial.length)
  return national.length >= 6 && national.length <= 14
}

interface PhoneFieldProps {
  value: string
  onChange: (e164: string) => void
  onValidityChange?: (valid: boolean) => void
  label?: string
  required?: boolean
}

export default function PhoneField({ value, onChange, onValidityChange, label, required }: PhoneFieldProps) {
  const { t, isRTL } = useLanguage()
  const [country, setCountry] = useState<Country>(DEFAULT_COUNTRY)
  const [local, setLocal] = useState('')
  const [synced, setSynced] = useState(false)
  const lastEmitted = useRef<string | null>(null)

  // `value` may arrive after mount (e.g. profile data fetched async) -- sync
  // our internal country+local split from it once, the first time it's
  // non-empty. Skip when the incoming value is just our own onChange call
  // echoed back through the parent's state, or every keystroke would get
  // re-parsed and clobbered (e.g. typing "0501234567" would collapse to
  // "501234567" mid-type, since a bare leading "0" round-trips as "").
  useEffect(() => {
    if (synced || !value || value === lastEmitted.current) return
    const parsed = findCountryForE164(value)
    if (parsed) {
      setCountry(parsed.country)
      setLocal(parsed.local)
    } else {
      setLocal(value)
    }
    setSynced(true)
  }, [value, synced])

  const e164 = normalizePhone(local, country.dial)
  const valid = isPhoneValid(e164, country.dial)

  useEffect(() => {
    onValidityChange?.(valid)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valid])

  const emit = (e164: string) => {
    lastEmitted.current = e164
    onChange(e164)
  }

  const handleLocalChange = (v: string) => {
    setLocal(v)
    emit(normalizePhone(v, country.dial))
  }

  const handleCountryChange = (dial: string) => {
    const next = findCountryByDial(dial)
    setCountry(next)
    emit(normalizePhone(local, next.dial))
  }

  const showError = local.length > 0 && !valid

  const inputStyle: React.CSSProperties = {
    border: showError ? '1.5px solid #d32f2f' : '1.5px solid #e8e8e8',
    background: '#fafafa',
    borderRadius: 12,
    padding: '12px 14px',
    fontSize: 15,
    width: '100%',
    outline: 'none',
    boxSizing: 'border-box',
    color: '#1a1a1a',
    textAlign: isRTL ? 'right' : 'left',
    direction: isRTL ? 'rtl' : 'ltr',
  }
  const selectStyle: React.CSSProperties = {
    border: '1.5px solid #e8e8e8',
    background: '#fafafa',
    borderRadius: 12,
    padding: '0 8px',
    fontSize: 15,
    flexShrink: 0,
    outline: 'none',
  }
  const onFocus = (e: React.FocusEvent<HTMLInputElement>) => { e.target.style.borderColor = '#e91e8c' }
  const onBlur = (e: React.FocusEvent<HTMLInputElement>) => { e.target.style.borderColor = showError ? '#d32f2f' : '#e8e8e8' }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {label !== undefined && (
        <label style={{ fontSize: 13, fontWeight: 600, color: '#3a3a3a', textAlign: isRTL ? 'right' : 'left' }}>
          {label}{required && ' *'}
        </label>
      )}
      <div style={{ display: 'flex', gap: 8, direction: 'ltr' }}>
        <select
          value={country.dial}
          onChange={e => handleCountryChange(e.target.value)}
          aria-label={t('phone_field', 'country')}
          style={selectStyle}
        >
          {COUNTRIES.map(c => (
            <option key={c.code} value={c.dial}>{c.flag} {c.dial}</option>
          ))}
        </select>
        <input
          type="tel"
          value={local}
          onChange={e => handleLocalChange(e.target.value)}
          placeholder={country.dial === '+971' ? '050 000 0000' : t('phone_field', 'placeholder_generic')}
          onFocus={onFocus} onBlur={onBlur}
          style={{ ...inputStyle, flex: 1 }}
          aria-invalid={showError}
        />
      </div>
      {showError && (
        <p style={{ fontSize: 12, color: '#d32f2f', margin: 0, textAlign: isRTL ? 'right' : 'left' }}>
          {country.dial === '+971' ? t('phone_field', 'err_invalid_uae') : t('phone_field', 'err_invalid_generic')}
        </p>
      )}
    </div>
  )
}
