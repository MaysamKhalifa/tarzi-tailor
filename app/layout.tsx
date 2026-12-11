import type { Metadata, Viewport } from 'next'
import './globals.css'
import { AppProvider } from '@/lib/context/AppContext'
import { LanguageProvider } from '@/lib/context/LanguageContext'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://tailors.tarzi.ae'

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: 'Tarzi Tailor Portal',
  description: 'Manage your tailoring orders, chat with customers, and grow your business.',
  applicationName: 'Tarzi Tailor',
  authors: [{ name: 'Tarzi' }],
  openGraph: {
    type: 'website',
    url: APP_URL,
    siteName: 'Tarzi Tailor Portal',
    title: 'Tarzi Tailor Portal',
    description: 'Manage your tailoring orders, chat with customers, and grow your business.',
    images: [
      {
        url: '/opengraph-image',
        width: 1200,
        height: 630,
        alt: 'Tarzi Tailor Portal',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Tarzi Tailor Portal',
    description: 'Manage your tailoring orders, chat with customers, and grow your business.',
    images: ['/opengraph-image'],
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
      { url: '/icon-512.png', type: 'image/png', sizes: '512x512' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  manifest: '/manifest.json',
}

export const viewport: Viewport = {
  themeColor: '#e91e8c',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Fallback OG tags for older crawlers (WhatsApp/iMessage use these) */}
        <meta property="og:image" content={`${APP_URL}/opengraph-image`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:title" content="Tarzi Tailor Portal" />
        <meta property="og:description" content="Manage your tailoring orders, chat with customers, and grow your business." />
        <meta property="og:url" content={APP_URL} />
        <meta property="og:site_name" content="Tarzi Tailor Portal" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content={`${APP_URL}/opengraph-image`} />
      </head>
      <body>
        <AppProvider>
          <LanguageProvider>
            <div style={{ maxWidth: 430, margin: '0 auto', minHeight: '100dvh', background: 'white' }}>
              {children}
            </div>
          </LanguageProvider>
        </AppProvider>
      </body>
    </html>
  )
}
