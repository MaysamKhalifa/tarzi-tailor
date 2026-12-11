import { ImageResponse } from 'next/og'
import { LOGO_DATA_URI } from '@/lib/brand/logoDataUri'

export const runtime = 'edge'
export const alt = 'Tarzi Tailor Portal'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OGImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #e91e8c 0%, #f06292 100%)',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        {/* Card */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 28,
          }}
        >
          {/* Logo */}
          <img
            src={LOGO_DATA_URI}
            width={240}
            height={240}
            style={{ borderRadius: 48, boxShadow: '0 8px 40px rgba(0,0,0,0.25)' }}
          />

          {/* App name */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                fontSize: 56,
                fontWeight: 800,
                color: 'white',
                letterSpacing: '-1px',
                lineHeight: 1,
              }}
            >
              Tailor Portal
            </div>
            <div
              style={{
                fontSize: 30,
                color: 'rgba(255,255,255,0.88)',
                fontWeight: 500,
                letterSpacing: '0.5px',
              }}
            >
              Grow Your Tailoring Business
            </div>
          </div>

          {/* Tagline chips */}
          <div style={{ display: 'flex', gap: 16, marginTop: 8 }}>
            {['Orders', 'Chat', 'Schedule'].map(label => (
              <div
                key={label}
                style={{
                  background: 'rgba(255,255,255,0.2)',
                  color: 'white',
                  borderRadius: 100,
                  padding: '10px 24px',
                  fontSize: 22,
                  fontWeight: 600,
                  border: '1.5px solid rgba(255,255,255,0.35)',
                }}
              >
                {label}
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
    { ...size }
  )
}
