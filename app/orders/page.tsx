'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Scissors, Sparkles, RefreshCw, Calendar, Clock, DollarSign, FileText, ChevronRight, CheckCircle, Package } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useApp } from '@/lib/context/AppContext'
import { useLanguage } from '@/lib/context/LanguageContext'
import BottomNav from '@/components/layout/BottomNav'
import type { Order } from '@/types/database'

type Tab = 'new' | 'all'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getStatusStyle(status: string, t: (s: 'orders', k: any) => string): { color: string; bg: string; label: string } {
  const map: Record<string, { color: string; bg: string; labelKey: string }> = {
    pending:     { color: '#f57c00', bg: '#fff3e0', labelKey: 'pending' },
    confirmed:   { color: '#1565c0', bg: '#e3f2fd', labelKey: 'confirmed' },
    in_progress: { color: '#7b1fa2', bg: '#f3e5f5', labelKey: 'in_progress' },
    ready:       { color: '#2e7d32', bg: '#e8f5e9', labelKey: 'ready' },
    delivered:   { color: '#2e7d32', bg: '#e8f5e9', labelKey: 'delivered' },
    cancelled:   { color: '#d32f2f', bg: '#fff0f0', labelKey: 'cancelled' },
  }
  const entry = map[status] ?? map.pending
  return { color: entry.color, bg: entry.bg, label: t('orders', entry.labelKey) }
}

function ServiceIcon({ type }: { type: Order['service_type'] }) {
  if (type === 'alterations') return <Scissors size={18} color="#e91e8c" />
  if (type === 'from_scratch') return <Sparkles size={18} color="#e91e8c" />
  return <RefreshCw size={18} color="#e91e8c" />
}

interface QuickAcceptFormProps {
  orderId: string
  agreedPrice: number | null
  onSuccess: () => void
  onCancel: () => void
}

function QuickAcceptForm({ orderId, agreedPrice, onSuccess, onCancel }: QuickAcceptFormProps) {
  const { user } = useApp()
  const { t, isRTL } = useLanguage()
  // Price is only editable here when the order has no customer-agreed price yet
  // (legacy/edge-case orders). Whenever the customer already locked in a price
  // at checkout, the tailor must not be able to overwrite it — see
  // app/orders/[id]/respond/page.tsx, which treats order.price as fixed.
  const needsPrice = agreedPrice == null
  const [price, setPrice] = useState('')
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleAccept = async () => {
    if (needsPrice && (!price || isNaN(Number(price)) || Number(price) <= 0)) {
      setError('Please enter a valid price.')
      return
    }
    setLoading(true)
    setError('')
    const supabase = createClient()

    // Fetch tailor's shop_name for the customer-facing tailor_name field and
    // notification message (same lookup used by the respond-page accept flow —
    // without this, orders claimed via quick-accept show "Pending assignment"
    // forever on the customer's Orders page even after being confirmed).
    let shopName = user?.user_metadata?.full_name ?? 'Your tailor'
    if (user?.id) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('shop_name, full_name')
        .eq('id', user.id)
        .single()
      if (profile) shopName = profile.shop_name || profile.full_name || shopName
    }

    const { data: updated, error: err } = await supabase
      .from('orders')
      .update({
        status: 'confirmed',
        // Only set tailor_price for the no-agreed-price edge case — never
        // overwrite an already-agreed order.price.
        ...(needsPrice ? { tailor_price: Number(price) } : {}),
        tailor_note: note || null,
        tailor_id: user?.id,
        tailor_name: shopName,
      })
      .eq('id', orderId)
      .select('user_id')
      .single()
    setLoading(false)
    if (err) {
      setError('Failed to accept order. Try again.')
    } else {
      // Notify the customer (fire-and-forget — .then() is required to actually
      // trigger the request; supabase-js query builders are lazy thenables and
      // a bare un-awaited call silently never sends the request)
      if (updated?.user_id) {
        supabase.from('notifications').insert({
          user_id: updated.user_id,
          order_id: orderId,
          type: 'order_accepted',
          title: 'Order Accepted! 🎉',
          message: `Your order has been accepted by ${shopName}. You will be contacted for pickup details.`,
        }).then(() => {})
      }
      onSuccess()
    }
  }

  return (
    <div
      dir={isRTL ? 'rtl' : undefined}
      style={{
        marginTop: 10,
        background: '#fdf2f8',
        borderRadius: 12,
        padding: '14px 14px 10px',
        border: '1px solid #f8bbd9',
      }}
    >
      <p style={{ fontSize: 12, fontWeight: 700, color: '#e91e8c', marginBottom: 8, textAlign: isRTL ? 'right' : 'left' }}>
        {needsPrice ? t('orders', 'set_price') : t('orders', 'confirm_price')}
      </p>
      <div style={{ marginBottom: 8 }}>
        <label style={{ fontSize: 11, color: '#757575', fontWeight: 600 }}>{t('orders', 'your_price')} {needsPrice && '*'}</label>
        {needsPrice ? (
          <div style={{ display: 'flex', alignItems: 'center', marginTop: 4, background: 'white', borderRadius: 8, border: '1px solid #f0f0f0', padding: '8px 10px', gap: 6, flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <span style={{ fontSize: 13, color: '#9e9e9e', fontWeight: 600 }}>{t('common', 'aed')}</span>
            <input
              type="number"
              value={price}
              onChange={e => setPrice(e.target.value)}
              placeholder="0"
              min="0"
              style={{ flex: 1, border: 'none', outline: 'none', fontSize: 14, fontWeight: 700, color: '#1a1a1a', background: 'transparent', textAlign: isRTL ? 'right' : 'left' }}
            />
          </div>
        ) : (
          // Agreed price is fixed — shown read-only, not editable by the tailor.
          <div style={{ display: 'flex', alignItems: 'center', marginTop: 4, background: '#f0f0f0', borderRadius: 8, padding: '8px 10px', gap: 6, flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: '#1a1a1a' }}>{t('common', 'aed')} {agreedPrice}</span>
          </div>
        )}
      </div>
      <div style={{ marginBottom: 10 }}>
        <label style={{ fontSize: 11, color: '#757575', fontWeight: 600 }}>{t('orders', 'your_note')}</label>
        <textarea
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="Any notes..."
          rows={2}
          style={{ marginTop: 4, width: '100%', background: 'white', border: '1px solid #f0f0f0', borderRadius: 8, padding: '8px 10px', fontSize: 13, color: '#1a1a1a', resize: 'none', outline: 'none', boxSizing: 'border-box', textAlign: isRTL ? 'right' : 'left' }}
        />
      </div>
      {error && <p style={{ fontSize: 12, color: '#d32f2f', marginBottom: 8 }}>{error}</p>}
      <div style={{ display: 'flex', gap: 8, flexDirection: isRTL ? 'row-reverse' : 'row' }}>
        <button
          onClick={onCancel}
          style={{ flex: 1, padding: '9px 0', borderRadius: 8, border: '1px solid #e0e0e0', background: 'white', fontSize: 13, fontWeight: 600, color: '#757575', cursor: 'pointer' }}
        >
          {t('common', 'cancel')}
        </button>
        <button
          onClick={handleAccept}
          disabled={loading}
          style={{ flex: 2, padding: '9px 0', borderRadius: 8, border: 'none', background: loading ? '#f8bbd9' : '#e91e8c', fontSize: 13, fontWeight: 700, color: 'white', cursor: loading ? 'not-allowed' : 'pointer' }}
        >
          {loading ? t('common', 'loading') : t('orders', 'confirm_btn')}
        </button>
      </div>
    </div>
  )
}

interface OrderCardProps {
  order: Order
  onRefresh: () => void
}

function OrderCard({ order, onRefresh }: OrderCardProps) {
  const router = useRouter()
  const { t, isRTL } = useLanguage()
  const [showAccept, setShowAccept] = useState(false)
  const s = getStatusStyle(order.status, t)

  return (
    <div
      dir={isRTL ? 'rtl' : undefined}
      style={{
        background: 'white',
        borderRadius: 16,
        padding: '16px',
        marginBottom: 12,
        boxShadow: '0 2px 12px rgba(0,0,0,0.06)',
        border: '1px solid #f5f5f5',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 10, flexDirection: isRTL ? 'row-reverse' : 'row' }}>
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            background: '#fdf2f8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <ServiceIcon type={order.service_type} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <span style={{ fontSize: 15, fontWeight: 800, color: '#1a1a1a', textTransform: 'capitalize' }}>
              {order.garment_type}
            </span>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: s.color,
                background: s.bg,
                borderRadius: 20,
                padding: '3px 9px',
                whiteSpace: 'nowrap',
              }}
            >
              {s.label}
            </span>
          </div>
          <p style={{ fontSize: 11, color: '#9e9e9e', marginTop: 1, textAlign: isRTL ? 'right' : 'left' }}>#{order.order_number}</p>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 8, flexDirection: isRTL ? 'row-reverse' : 'row' }}>
        {order.pickup_date && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <Calendar size={12} color="#9e9e9e" />
            <span style={{ fontSize: 12, color: '#616161' }}>{order.pickup_date}</span>
          </div>
        )}
        {order.pickup_time && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <Clock size={12} color="#9e9e9e" />
            <span style={{ fontSize: 12, color: '#616161' }}>{order.pickup_time}</span>
          </div>
        )}
        {order.tailor_price != null && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <DollarSign size={12} color="#9e9e9e" />
            <span style={{ fontSize: 12, color: '#616161', fontWeight: 700 }}>{t('common', 'aed')} {order.tailor_price}</span>
          </div>
        )}
      </div>

      {order.comments && (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, marginBottom: 10, flexDirection: isRTL ? 'row-reverse' : 'row' }}>
          <FileText size={12} color="#bdbdbd" style={{ marginTop: 2 }} />
          <p style={{ fontSize: 12, color: '#757575', fontStyle: 'italic', lineHeight: 1.4, textAlign: isRTL ? 'right' : 'left' }}>
            {order.comments.length > 60 ? order.comments.slice(0, 60) + '…' : order.comments}
          </p>
        </div>
      )}

      {showAccept ? (
        <QuickAcceptForm
          orderId={order.id}
          agreedPrice={order.price}
          onSuccess={() => { setShowAccept(false); onRefresh() }}
          onCancel={() => setShowAccept(false)}
        />
      ) : (
        <div style={{ display: 'flex', gap: 8, marginTop: 4, flexDirection: isRTL ? 'row-reverse' : 'row' }}>
          <button
            onClick={() => router.push(`/orders/${order.id}`)}
            style={{
              flex: 1,
              padding: '9px 0',
              borderRadius: 10,
              border: '1.5px solid #e91e8c',
              background: 'white',
              fontSize: 13,
              fontWeight: 700,
              color: '#e91e8c',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              flexDirection: isRTL ? 'row-reverse' : 'row',
            }}
          >
            {t('orders', 'view_details')}
            <ChevronRight size={14} color="#e91e8c" style={{ transform: isRTL ? 'scaleX(-1)' : undefined }} />
          </button>
          {order.status === 'pending' && (
            <button
              onClick={() => setShowAccept(true)}
              style={{
                flex: 1,
                padding: '9px 0',
                borderRadius: 10,
                border: 'none',
                background: '#e91e8c',
                fontSize: 13,
                fontWeight: 700,
                color: 'white',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              }}
            >
              <CheckCircle size={14} color="white" />
              {t('orders', 'accept')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default function OrdersPage() {
  const { user } = useApp()
  const { t, isRTL } = useLanguage()
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('new')

  const fetchOrders = async () => {
    if (!user) return
    setLoading(true)
    const supabase = createClient()
    // Show all unclaimed pending orders (available for any tailor) + this tailor's own orders
    const { data } = await supabase
      .from('orders')
      .select('*')
      .or(`tailor_id.eq.${user.id},and(tailor_id.is.null,status.eq.pending)`)
      .order('created_at', { ascending: false })
    setOrders(data ?? [])
    setLoading(false)
  }

  useEffect(() => {
    if (!user) return
    fetchOrders()

    // Realtime: new orders come in live
    const supabase = createClient()
    const channel = supabase
      .channel(`tailor-orders:${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'orders',
      }, () => {
        fetchOrders()
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  const displayed = tab === 'new'
    ? orders.filter(o => o.status === 'pending')
    : orders

  const newCount = orders.filter(o => o.status === 'pending').length

  return (
    <div dir={isRTL ? 'rtl' : undefined} style={{ minHeight: '100vh', background: '#f9f9f9', maxWidth: 430, margin: '0 auto' }}>
      {/* Pink gradient header */}
      <div
        style={{
          background: 'linear-gradient(135deg, #e91e8c 0%, #ff6bb3 100%)',
          padding: '52px 20px 24px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexDirection: isRTL ? 'row-reverse' : 'row' }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 900, color: 'white', textAlign: isRTL ? 'right' : 'left' }}>{t('orders', 'title')}</h1>
            <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.8)', marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
              {t('orders', 'no_new_sub')}
            </p>
          </div>
          {newCount > 0 && (
            <div
              style={{
                marginLeft: isRTL ? undefined : 'auto',
                marginRight: isRTL ? 'auto' : undefined,
                background: 'white',
                borderRadius: 20,
                padding: '4px 14px',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              }}
            >
              <span style={{ fontSize: 20, fontWeight: 900, color: '#e91e8c' }}>{newCount}</span>
              <span style={{ fontSize: 11, color: '#e91e8c', fontWeight: 600 }}>{t('orders', 'new')}</span>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div
        style={{
          background: 'white',
          padding: '0 20px',
          borderBottom: '1px solid #f0f0f0',
          display: 'flex',
          gap: 0,
          flexDirection: isRTL ? 'row-reverse' : 'row',
        }}
      >
        {(['new', 'all'] as Tab[]).map(tabKey => (
          <button
            key={tabKey}
            onClick={() => setTab(tabKey)}
            style={{
              padding: '14px 20px',
              fontSize: 14,
              fontWeight: 700,
              color: tab === tabKey ? '#e91e8c' : '#9e9e9e',
              background: 'transparent',
              border: 'none',
              borderBottom: tab === tabKey ? '2px solid #e91e8c' : '2px solid transparent',
              cursor: 'pointer',
              marginBottom: -1,
            }}
          >
            {tabKey === 'new' ? t('orders', 'new') : t('orders', 'title')}
            {tabKey === 'new' && newCount > 0 && (
              <span
                style={{
                  marginLeft: isRTL ? undefined : 6,
                  marginRight: isRTL ? 6 : undefined,
                  background: '#e91e8c',
                  color: 'white',
                  borderRadius: 10,
                  padding: '1px 7px',
                  fontSize: 11,
                  fontWeight: 800,
                }}
              >
                {newCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Order list */}
      <div style={{ padding: '16px 16px 100px' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px 0' }}>
            <div
              style={{
                width: 36,
                height: 36,
                border: '3px solid #f8bbd9',
                borderTopColor: '#e91e8c',
                borderRadius: '50%',
                animation: 'spin 0.8s linear infinite',
                margin: '0 auto',
              }}
            />
            <p style={{ fontSize: 13, color: '#9e9e9e', marginTop: 12 }}>{t('common', 'loading')}</p>
          </div>
        ) : displayed.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 20px' }}>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 32,
                background: '#fdf2f8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px',
              }}
            >
              <Package size={28} color="#e91e8c" />
            </div>
            <p style={{ fontSize: 16, fontWeight: 700, color: '#1a1a1a' }}>
              {tab === 'new' ? t('orders', 'no_new') : t('orders', 'no_orders')}
            </p>
            <p style={{ fontSize: 13, color: '#9e9e9e', marginTop: 4 }}>
              {tab === 'new' ? t('orders', 'no_new_sub') : t('orders', 'no_active_sub')}
            </p>
          </div>
        ) : (
          displayed.map(order => (
            <OrderCard key={order.id} order={order} onRefresh={fetchOrders} />
          ))
        )}
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      <BottomNav />
    </div>
  )
}
