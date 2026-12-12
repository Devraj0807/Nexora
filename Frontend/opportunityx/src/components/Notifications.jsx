import { useEffect, useState } from 'react'
import { Bell, X } from 'lucide-react'

export const KIND = { success: '#4ade80', error: '#fb7185', deadline: '#ffd166', info: '#52e0f0' }
const time = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function NotificationBell({ notes, setNotes }) {
  const [open, setOpen] = useState(false)
  const supported = typeof Notification !== 'undefined'
  const [permission, setPermission] = useState(supported ? Notification.permission : 'unsupported')
  const unread = notes.filter((n) => !n.read).length

  useEffect(() => {
    if (!open) return
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [open])

  const toggle = () => {
    if (open) setNotes((list) => list.map((n) => ({ ...n, read: true })))
    setOpen(!open)
  }

  return (
    <div className="relative">
      <button onClick={toggle} aria-expanded={open} aria-label={`Notifications, ${unread} unread`} className="glass relative grid size-12 place-items-center">
        <Bell />
        {unread > 0 && <span className="absolute -right-1 -top-1 grid h-6 min-w-6 place-items-center rounded-full bg-feed px-1 text-sm font-bold text-ground">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-[min(22rem,90vw)] rounded-2xl border border-line bg-panel p-3 shadow-2xl">
          <div className="flex items-center justify-between gap-2 px-1 pb-2">
            <h2 className="text-lg font-bold">Notifications</h2>
            {notes.length > 0 && <button onClick={() => setNotes((list) => list.map((n) => ({ ...n, read: true, hidden: true })))} className="text-sm text-scan">Clear all</button>}
          </div>
          {permission === 'default' && (
            <button onClick={() => Notification.requestPermission().then(setPermission)} className="mb-2 w-full rounded-lg bg-scan py-2 font-bold text-ground">Turn on desktop alerts</button>
          )}
          {permission === 'denied' && <p className="mb-2 text-sm text-soft">Desktop alerts are blocked in your browser settings.</p>}
          <ul className="max-h-96 space-y-2 overflow-y-auto">
            {notes.filter((n) => !n.hidden).map((n) => (
              <li key={n.id} className={`rounded-xl border-l-4 p-3 ${n.read ? 'bg-ground/50' : 'bg-white/10'}`} style={{ borderColor: KIND[n.kind] }}>
                <p className="font-bold">{n.title}</p>
                <p className="text-sm text-soft">{n.body}</p>
                <p className="mt-1 text-xs text-soft">{time(n.at)}</p>
              </li>
            ))}
            {!notes.some((n) => !n.hidden) && <li className="p-4 text-center text-soft">No notifications yet. Search results and deadline reminders appear here.</li>}
          </ul>
        </div>
      )}
    </div>
  )
}

export function Toasts({ toasts, dismiss }) {
  return (
    <div aria-live="polite" className="fixed bottom-4 right-4 z-40 w-[min(22rem,92vw)] space-y-2">
      {toasts.map((t) => (
        <div key={t.id} className="slide-in flex gap-3 rounded-2xl border-l-8 bg-panel p-4 shadow-2xl" style={{ borderColor: KIND[t.kind] }}>
          <div className="min-w-0 flex-1">
            <p className="font-bold">{t.title}</p>
            <p className="text-sm text-soft">{t.body}</p>
          </div>
          <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="self-start"><X size={18} /></button>
        </div>
      ))}
    </div>
  )
}
