import { useCallback, useEffect, useState } from 'react'

export const CATEGORIES = ['Hackathon', 'Internship', 'Scholarship', 'Grant', 'Startup Program']

// Only real ISO dates are parsed; "Rolling" and other raw text is shown as written.
export function deadlineInfo(raw) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw || '')
  if (!m) return { label: raw || 'Deadline not listed', days: null }
  const date = new Date(+m[1], +m[2] - 1, +m[3])
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const days = Math.round((date - today) / 86400000)
  const nice = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const rel = days < 0 ? 'closed' : days === 0 ? 'today' : days === 1 ? 'tomorrow' : `${days} days left`
  return { label: `${nice}, ${rel}`, days }
}

// Writes on change only, and follows changes made in other windows.
export function useStored(key, initial) {
  const read = () => {
    try { return JSON.parse(localStorage.getItem(key)) ?? initial } catch { return initial }
  }
  const [value, setValue] = useState(read)
  const set = useCallback((update) => {
    setValue((prev) => {
      const next = typeof update === 'function' ? update(prev) : update
      try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* storage unavailable */ }
      return next
    })
  }, [key])
  useEffect(() => {
    const sync = (e) => { if (e.key === key) setValue(read()) }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])
  return [value, set]
}
