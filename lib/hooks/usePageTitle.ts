'use client'

import { useEffect } from 'react'

// No page sets its own <title> today (App Router metadata can't be exported
// from a 'use client' page), so every route shows the same root layout.tsx
// title -- this sets the browser tab title per page instead, in whatever
// language is already active, since callers pass an already-translated label.
export function usePageTitle(title?: string) {
  useEffect(() => {
    if (!title) { document.title = 'Tarzi Tailor Portal'; return }
    // Some page titles already read naturally with the brand name baked in
    // -- don't double it up with the "· Tarzi Tailor" suffix.
    document.title = title.includes('Tarzi') ? title : `${title} · Tarzi Tailor`
  }, [title])
}
