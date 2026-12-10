'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Scissors, Sparkles, RefreshCw, Check, Save } from 'lucide-react'
import BottomNav from '@/components/layout/BottomNav'
import PageHeader from '@/components/layout/PageHeader'
import { createClient } from '@/lib/supabase/client'
import { useApp } from '@/lib/context/AppContext'
import { useLanguage } from '@/lib/context/LanguageContext'

const GARMENT_OPTIONS = [
  'Kandoora', 'Abaya', 'Suit', 'Dress', 'Shirt', 'Blouse', 'Trousers',
  'Jalabiya', 'Gown', 'Kaftan', 'Thobe', 'Bisht', 'Skirt', 'Jacket', 'Other',
]

const TURNAROUND_OPTIONS = [
  { value: '1_day', label: 'Same / Next Day' },
  { value: '2_3_days', label: '2–3 Days' },
  { value: '1_week', label: '1 Week' },
  { value: '2_weeks', label: '2 Weeks' },
]

type ServiceKey = 'alterations' | 'from_scratch' | 'upcycling'

export default function ServicesPage() {
  const { user, loading: authLoading } = useApp()
  const router = useRouter()
  const { t, isRTL } = useLanguage()

  const [services, setServices] = useState<Record<ServiceKey, boolean>>({
    alterations: false,
    from_scratch: false,
    upcycling: false,
  })
  const [prices, setPrices] = useState<Record<ServiceKey, string>>({ alterations: '', from_scratch: '', upcycling: '' })
  const [garments, setGarments] = useState<string[]>(['Kandoora', 'Abaya'])
  const [turnaround, setTurnaround] = useState('2_3_days')
  const [loadingData, setLoadingData] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (authLoading) return
    if (!user) { router.replace('/login'); return }
  }, [user, authLoading, router])

  // Load existing per-tailor pricing from the real tailor_services table —
  // this is what the onboarding flow, admin page, and customer booking flow
  // all read/write, unlike the old (unused) profiles.services_json field.
  useEffect(() => {
    if (!user) return
    const loadServices = async () => {
      const supabase = createClient()
      const { data } = await supabase
        .from('tailor_services')
        .select('service_type, price_from')
        .eq('tailor_id', user.id)

      if (data) {
        const nextServices: Record<ServiceKey, boolean> = { alterations: false, from_scratch: false, upcycling: false }
        const nextPrices: Record<ServiceKey, string> = { alterations: '', from_scratch: '', upcycling: '' }
        data.forEach(row => {
          const key = row.service_type as ServiceKey
          if (key in nextServices) {
            nextServices[key] = true
            nextPrices[key] = String(row.price_from)
          }
        })
        setServices(nextServices)
        setPrices(nextPrices)
      }
      setLoadingData(false)
    }
    loadServices()
  }, [user])

  // Load any previously-saved garment specialties / turnaround time
  useEffect(() => {
    if (!user) return
    const supabase = createClient()
    supabase
      .from('profiles')
      .select('service_settings')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        const settings = data?.service_settings as { garments?: string[]; turnaround?: string } | null
        if (settings) {
          if (Array.isArray(settings.garments)) setGarments(settings.garments)
          if (typeof settings.turnaround === 'string') setTurnaround(settings.turnaround)
        }
      })
  }, [user])

  const toggleGarment = (g: string) =>
    setGarments(prev => prev.includes(g) ? prev.filter(x => x !== g) : [...prev, g])

  const handleSave = async () => {
    if (!user) return
    setError('')

    const enabledKeys = (Object.keys(services) as ServiceKey[]).filter(k => services[k])
    const disabledKeys = (Object.keys(services) as ServiceKey[]).filter(k => !services[k])

    for (const key of enabledKeys) {
      const val = prices[key].trim()
      if (!val || isNaN(Number(val)) || Number(val) <= 0) {
        setError(t('services', 'err_price'))
        return
      }
    }

    setSaving(true)
    const supabase = createClient()

    const ops = []
    if (enabledKeys.length > 0) {
      ops.push(supabase.from('tailor_services').upsert(
        enabledKeys.map(key => ({ tailor_id: user.id, service_type: key, price_from: Number(prices[key]) })),
        { onConflict: 'tailor_id,service_type' }
      ))
    }
    if (disabledKeys.length > 0) {
      ops.push(supabase.from('tailor_services').delete().eq('tailor_id', user.id).in('service_type', disabledKeys))
    }
    ops.push(supabase.from('profiles').upsert({
      id: user.id,
      service_settings: { garments, turnaround },
    }))

    const results = await Promise.all(ops)
    setSaving(false)

    if (results.some(r => r.error)) {
      setError(t('services', 'err_save'))
      return
    }
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const inputStyle = {
    border: '1.5px solid #e8e8e8',
    background: '#fafafa',
    borderRadius: 10,
    padding: '10px 12px',
    fontSize: 14,
    width: '100%',
    outline: 'none',
  }

  const SERVICE_ITEMS = [
    { key: 'alterations' as const, icon: Scissors, label: t('orders', 'alterations'), desc: 'Adjustments & repairs', color: '#e91e8c', bg: '#fce4ec' },
    { key: 'from_scratch' as const, icon: Sparkles, label: t('orders', 'from_scratch'), desc: 'Custom garments made fresh', color: '#7b1fa2', bg: '#f3e5f5' },
    { key: 'upcycling' as const, icon: RefreshCw, label: t('orders', 'upcycling'), desc: 'Transform existing clothes', color: '#2e7d32', bg: '#e8f5e9' },
  ]

  return (
    <div className="min-h-dvh bg-white pb-24" dir={isRTL ? 'rtl' : undefined}>
      <PageHeader title={t('services', 'title')} showBack={false} />

      <div className="px-5 py-4 flex flex-col gap-5">

        {error && (
          <div style={{ background: '#fff5f5', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 14px', color: '#dc2626', fontSize: 13 }}>
            {error}
          </div>
        )}

        {/* Service toggles */}
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: '#1a1a1a', marginBottom: 12, textAlign: isRTL ? 'right' : 'left' }}>
            {t('services', 'subtitle')}
          </h3>
          <div className="flex flex-col gap-3">
            {SERVICE_ITEMS.map(({ key, icon: Icon, label, desc, color, bg }) => {
              const enabled = services[key]
              return (
                <div key={key} className="rounded-2xl overflow-hidden"
                  style={{ border: `1.5px solid ${enabled ? color + '40' : '#f0f0f0'}` }}>
                  <button
                    onClick={() => setServices(prev => ({ ...prev, [key]: !prev[key] }))}
                    className="w-full flex items-center gap-3 p-4 text-left"
                    style={{ background: enabled ? bg : 'white', flexDirection: isRTL ? 'row-reverse' : 'row' }}
                  >
                    <div className="w-11 h-11 rounded-xl flex items-center justify-center"
                      style={{ background: enabled ? color : '#f0f0f0' }}>
                      <Icon size={20} color={enabled ? 'white' : '#bbb'} />
                    </div>
                    <div className="flex-1" style={{ textAlign: isRTL ? 'right' : 'left' }}>
                      <p style={{ fontSize: 15, fontWeight: 700, color: enabled ? '#1a1a1a' : '#9e9e9e' }}>{label}</p>
                      <p style={{ fontSize: 12, color: enabled ? '#555' : '#bbb' }}>{desc}</p>
                    </div>
                    <div className="w-6 h-6 rounded-full flex items-center justify-center"
                      style={{ background: enabled ? color : '#e0e0e0' }}>
                      {enabled && <Check size={14} color="white" />}
                    </div>
                  </button>

                  {enabled && (
                    <div className="px-4 pb-4 pt-1" style={{ background: bg }}>
                      <label style={{ fontSize: 12, fontWeight: 600, color: '#555', display: 'block', marginBottom: 5, textAlign: isRTL ? 'right' : 'left' }}>
                        {t('services', 'price')}
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2"
                          style={{ fontSize: 13, fontWeight: 700, color: color }}>{t('common', 'aed')}</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={prices[key]}
                          onChange={e => setPrices(prev => ({ ...prev, [key]: e.target.value.replace(/\D/g, '') }))}
                          placeholder="e.g. 50"
                          style={{ ...inputStyle, paddingLeft: 48 }}
                          onFocus={e => (e.target.style.borderColor = color)}
                          onBlur={e => (e.target.style.borderColor = '#e8e8e8')}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* Garment specialties */}
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: '#1a1a1a', marginBottom: 12, textAlign: isRTL ? 'right' : 'left' }}>
            {t('services', 'name')}
          </h3>
          <div className="flex flex-wrap gap-2" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            {GARMENT_OPTIONS.map(g => {
              const selected = garments.includes(g)
              return (
                <button key={g} onClick={() => toggleGarment(g)}
                  className="px-3 py-2 rounded-xl text-sm font-semibold transition-all"
                  style={{
                    background: selected ? 'linear-gradient(135deg, #e91e8c 0%, #f06292 100%)' : '#f5f5f5',
                    color: selected ? 'white' : '#555',
                  }}>
                  {g}
                </button>
              )
            })}
          </div>
        </div>

        {/* Turnaround */}
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: '#1a1a1a', marginBottom: 12, textAlign: isRTL ? 'right' : 'left' }}>
            {t('services', 'desc')}
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {TURNAROUND_OPTIONS.map(opt => (
              <button key={opt.value} onClick={() => setTurnaround(opt.value)}
                className="py-3 px-4 rounded-xl text-sm font-semibold transition-all"
                style={{
                  border: `2px solid ${turnaround === opt.value ? '#e91e8c' : '#e8e8e8'}`,
                  background: turnaround === opt.value ? '#fce4ec' : '#fafafa',
                  color: turnaround === opt.value ? '#e91e8c' : '#555',
                }}>
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Save */}
        <button
          onClick={handleSave}
          disabled={saving || loadingData}
          className="w-full py-4 rounded-full text-white font-bold text-base flex items-center justify-center gap-2"
          style={{
            background: saved ? '#4caf50' : (saving || loadingData) ? '#f9a0c8' : 'linear-gradient(135deg, #e91e8c 0%, #f06292 100%)',
            boxShadow: '0 4px 15px rgba(233,30,140,0.3)',
          }}
        >
          <Save size={18} />
          {saved ? t('common', 'done') : saving ? t('common', 'uploading') : t('services', 'save')}
        </button>
      </div>

      <BottomNav />
    </div>
  )
}
