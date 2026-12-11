'use client'

import { useApp } from '@/lib/context/AppContext'
import { useLanguage } from '@/lib/context/LanguageContext'
import PageHeader from '@/components/layout/PageHeader'
import ChangePasswordForm from '@/components/ChangePasswordForm'
import { usePageTitle } from '@/lib/hooks/usePageTitle'

export default function ChangePasswordPage() {
  const { user, profile } = useApp()
  const { t, isRTL } = useLanguage()
  usePageTitle(t('change_password', 'title'))

  return (
    <div style={{ minHeight: '100dvh', background: '#f7f7f7', maxWidth: 430, margin: '0 auto' }} dir={isRTL ? 'rtl' : 'ltr'}>
      <PageHeader title={t('change_password', 'title')} showBack />
      <div style={{ padding: '20px 24px 48px' }}>
        {user && (
          <ChangePasswordForm email={user.email || ''} fullName={profile?.full_name || ''} />
        )}
      </div>
    </div>
  )
}
