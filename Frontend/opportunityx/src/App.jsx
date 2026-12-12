import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, AppWindow, KanbanSquare, Radar } from 'lucide-react'
import { discover } from './api'
import { deadlineInfo, useStored } from './utils'
import { STATUS } from './theme'
import ProfilePanel from './components/ProfilePanel'
import AgentActivity from './components/AgentActivity'
import Feed from './components/Feed'
import PlanDrawer from './components/PlanDrawer'
import Challenge from './components/Challenge'
import Highlights from './components/Highlights'
import { celebrate } from './extras'
import { CATEGORIES } from './utils'
import Hero from './components/Hero'
import Tracker from './components/Tracker'
import ChatWidget from './components/ChatWidget'
import { NotificationBell, Toasts } from './components/Notifications'

const EMPTY = { skills: [], interests: [], categories: [], remote_only: false, paid_only: false, location: '', urls: '' }

const toRequest = (f) => ({
  skills: f.skills,
  interests: f.interests,
  categories: f.categories,
  preferences: { remote_only: f.remote_only, location: f.location.trim(), paid_only: f.paid_only },
  custom_urls: f.urls.split(/\s+/).filter(Boolean),
})

export default function App() {
  const [form, setForm] = useStored('ox-profile', EMPTY)
  const [tracked, setTracked] = useStored('ox-tracked', [])
  const [notes, setNotes] = useStored('ox-notes', [])
  const [toasts, setToasts] = useState([])
  const [view, setView] = useState(() => window.location.hash)
  const notesRef = useRef(notes)
  notesRef.current = notes
  const [running, setRunning] = useState(false)
  const [liveSources, setLiveSources] = useState({})
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [planFor, setPlanFor] = useState(null)
  const controller = useRef(null)
  const request = useRef(null)
  const plans = useRef(new Map())

  useEffect(() => {
    const onHash = () => setView(window.location.hash)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const onTracker = view === '#/tracker'

  // One entry point for every notification: bell list, on-screen toast, desktop alert.
  const notify = useCallback((kind, title, body, id = `${Date.now()}-${Math.random()}`) => {
    if (notesRef.current.some((n) => n.id === id)) return
    const note = { id, kind, title, body, at: Date.now(), read: false }
    notesRef.current = [note, ...notesRef.current]
    setNotes((list) => [note, ...list.filter((n) => n.id !== id)].slice(0, 50))
    setToasts((list) => [...list, note].slice(-3))
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 5000)
    try {
      if (Notification.permission === 'granted') new Notification(title, { body, tag: id })
    } catch { /* desktop alerts unsupported here */ }
  }, [setNotes])

  // Deadline reminders for tracked items: once at 7, 3 and 1 days out.
  useEffect(() => {
    const check = () => tracked.filter((t) => t.status !== 'completed').forEach((t) => {
      const { days, label } = deadlineInfo(t.item.deadline)
      if (days == null || days < 0 || days > 7) return
      const stage = days <= 1 ? 1 : days <= 3 ? 3 : 7
      notify('deadline', 'Deadline coming up', `${t.item.title}: ${label}`, `due-${t.id}-${stage}`)
    })
    check()
    const timer = setInterval(check, 60000)
    return () => clearInterval(timer)
  }, [tracked, notify])

  const entryFor = (item, status) => ({ id: item.id, item, status, done: [], total: 0 })

  const track = (item) => {
    setTracked((list) => (list.some((t) => t.id === item.id) ? list : [...list, entryFor(item, 'pending')]))
    notify('info', 'Added to Pending', item.title)
  }
  const addCustomTask = ({ title, category, deadline, organizer, application_url }) => {
    const cleanUrl = /^https?:\/\//i.test(application_url || '') ? application_url : ''
    const item = {
      id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      organizer: organizer || 'Upcoming Task',
      category: category || 'Hackathon',
      deadline: deadline || null,
      deadline_raw: deadline || 'Not specified',
      eligibility: 'Personal upcoming task',
      reward: 'Custom milestone',
      application_url: cleanUrl,
      source_url: cleanUrl,
      match_score: 100,
      match_reason: 'Added directly to your upcoming tasks.',
      tags: [],
    }
    setTracked((list) => [entryFor(item, 'pending'), ...list])
    notify('info', 'Added to Pending', item.title)
  }
  const move = (id, status) => {
    const entry = tracked.find((t) => t.id === id)
    if (!entry || entry.status === status) return
    setTracked((list) => list.map((t) => (t.id === id ? { ...t, status } : t)))
    if (status === 'completed') celebrate()
    notify(status === 'completed' ? 'success' : 'info', `Moved to ${STATUS[status].label}`, entry.item.title)
  }
  const remove = (id) => setTracked((list) => list.filter((t) => t.id !== id))

  // Ticking a task starts the work: the item moves to Working.
  const toggleTask = (item, label, total) => {
    const entry = tracked.find((t) => t.id === item.id) || entryFor(item, 'pending')
    const done = entry.done.includes(label) ? entry.done.filter((d) => d !== label) : [...entry.done, label]
    const status = entry.status === 'pending' ? 'working' : entry.status
    const next = { ...entry, done, total, status }
    setTracked((list) => (list.some((t) => t.id === item.id) ? list.map((t) => (t.id === item.id ? next : t)) : [...list, next]))
    if (status !== entry.status) notify('info', 'Moved to Working', item.title)
    if (done.length === total && entry.done.length < total) notify('success', 'Checklist complete', `Apply, then move "${item.title}" to Completed.`)
  }

  const run = async (profile) => {
    controller.current?.abort()
    const ctrl = (controller.current = new AbortController())
    request.current = profile
    plans.current = new Map()
    setRunning(true)
    setLiveSources({})
    setError('')
    setResult(null)
    try {
      const data = await discover(profile, ctrl.signal, (ev) => {
        if (!ev.url) return
        setLiveSources((prev) => {
          const cur = prev[ev.url] || { url: ev.url, status: 'scanning', purpose: 'Connecting to TinyFish...', count: 0 }
          if (ev.type === 'STREAMING_URL') return { ...prev, [ev.url]: { ...cur, streamingUrl: ev.streaming_url } }
          if (ev.type === 'PROGRESS') return { ...prev, [ev.url]: { ...cur, purpose: ev.purpose || cur.purpose } }
          if (ev.type === 'SOURCE_DONE') return { ...prev, [ev.url]: { ...cur, status: 'success', count: ev.count ?? 0, streamingUrl: ev.streaming_url || cur.streamingUrl, purpose: `Extracted ${ev.count ?? 0} opportunities` } }
          if (ev.type === 'SOURCE_ERROR') return { ...prev, [ev.url]: { ...cur, status: 'failed', purpose: ev.error || 'Failed' } }
          return prev
        })
      })
      if (controller.current === ctrl) {
        setResult(data)
        const n = data.opportunities.length
        const best = [...data.opportunities].sort((x, y) => y.match_score - x.match_score)[0]
        notify(n ? 'success' : 'info', `Scan finished: ${n} found`, best ? `Top match: ${best.title} (${Math.round(best.match_score)}%)` : 'Try more categories or add a page to inspect.')
      }
    } catch (e) {
      if (!ctrl.signal.aborted) { setError(e.message); notify('error', 'Scan failed', e.message) }
    } finally {
      if (controller.current === ctrl) setRunning(false)
    }
  }

  // Judge's challenge: scan one pasted page using whatever profile is filled in.
  const challenge = (url) => {
    const r = toRequest(form)
    run({ ...r, categories: r.categories.length ? r.categories : CATEGORIES, custom_urls: [url] })
  }

  const cancel = () => { controller.current?.abort(); setRunning(false) }
  const closePlan = useCallback(() => setPlanFor(null), [])
  const allFailed = result && result.sources.length > 0 && result.sources.every((s) => s.status !== 'success') && result.opportunities.length === 0

  const openCount = tracked.filter((t) => t.status !== 'completed').length
  const openTracker = () => { window.location.hash = '/tracker' }
  const nav = (active) => `flex items-center gap-2 rounded-2xl px-4 py-2.5 font-bold ${active ? 'bg-ink text-ground' : 'text-soft hover:text-ink'}`
  const current = planFor && tracked.find((t) => t.id === planFor.id)

  return (
    <div className="mx-auto max-w-[1600px] p-4 lg:p-6">
      <header className="relative z-20 mb-5 flex flex-wrap items-center gap-3">
        <div className="mr-auto flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-scan via-profile to-feed text-ground"><Radar size={28} /></span>
          <h1 className="text-3xl font-extrabold tracking-tight">OpportunityX</h1>
        </div>
        <nav className="glass flex gap-1 p-1">
          <a href="#/" aria-current={!onTracker ? 'page' : undefined} className={nav(!onTracker)}><Radar size={18} /> Discover</a>
          <a href="#/tracker" aria-current={onTracker ? 'page' : undefined} className={nav(onTracker)}><KanbanSquare size={18} /> Tracker {openCount > 0 && <span className="rounded-full bg-feed px-2 text-sm text-ground">{openCount}</span>}</a>
        </nav>
        <button onClick={() => window.open(`${window.location.pathname}#/tracker`, 'ox-tracker', 'width=1200,height=800')}
          className="glass flex h-12 items-center gap-2 px-4 font-bold"><AppWindow size={18} /> Tracker in new window</button>
        <NotificationBell notes={notes} setNotes={setNotes} />
      </header>

      {onTracker && <Tracker tracked={tracked} onMove={move} onRemove={remove} onPlan={setPlanFor} onAddTask={addCustomTask} />}

      {/* Hidden rather than unmounted, so filters and drafts survive a visit to the tracker */}
      <div className={onTracker ? 'hidden' : 'grid items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]'}>
        <ProfilePanel form={form} setForm={setForm} running={running} onCancel={cancel}
          onSubmit={(f) => run(toRequest(f))} />

        <main className="min-w-0 space-y-5">
          {(error || allFailed) && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-rose-400 bg-panel p-4">
              <AlertTriangle className="text-rose-400" />
              <p className="flex-1">{error || 'Every source failed or timed out. Retry, or add a different page to inspect.'}</p>
              <button onClick={() => run(request.current)} className="rounded-lg bg-ink px-4 py-2 font-bold text-ground">Retry</button>
            </div>
          )}

          {(running || result) && <AgentActivity running={running} run={result} liveSources={liveSources} />}
          {!running && !result && <><Challenge onRun={challenge} /><Hero /></>}
          {!running && result && <Highlights items={result.opportunities} onPlan={setPlanFor} />}
          {!running && result && (
            <Feed items={result.opportunities} skills={request.current?.skills || []} tracked={tracked} onTrack={track} onPlan={setPlanFor} onOpenTracker={openTracker} />
          )}
        </main>
      </div>

      {planFor && (
        <PlanDrawer key={planFor.id} item={planFor} profile={request.current || toRequest(form)} cache={plans.current}
          done={current?.done || []} onToggle={(label, total) => toggleTask(planFor, label, total)} onClose={closePlan} />
      )}
      <ChatWidget
        profile={request.current || toRequest(form)}
        opportunities={result?.opportunities || []}
        onOpenPlan={setPlanFor}
        onDiscovered={(data) => {
          setResult(data)
          if (data.opportunities?.length) {
            notify('success', `TinyFish scan finished: ${data.opportunities.length} found`, 'Loaded into your feed and AI chat.')
          }
        }}
      />
      <Toasts toasts={toasts} dismiss={(id) => setToasts((list) => list.filter((t) => t.id !== id))} />
    </div>
  )
}
