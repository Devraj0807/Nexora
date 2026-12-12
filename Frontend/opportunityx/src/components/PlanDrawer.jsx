import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Copy, X } from 'lucide-react'
import { getPlan, safeUrl } from '../api'
import { downloadCalendar, hasDate } from '../extras'
import { deadlineInfo } from '../utils'

const PRIORITY = { high: 'bg-rose-300', medium: 'bg-amber-300', low: 'bg-slate-300' }
const text = (x, ...keys) => (typeof x === 'string' ? x : keys.map((k) => x?.[k]).find(Boolean) || '')

export default function PlanDrawer({ item, profile, cache, done, onToggle, onClose }) {
  const [plan, setPlan] = useState(cache.get(item.id) || null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [copied, setCopied] = useState(false)
  const dialog = useRef(null)
  const close = useCallback(() => onClose(), [onClose])

  // A native modal dialog traps focus, closes on Escape and restores focus.
  useEffect(() => { if (!dialog.current.open) dialog.current.showModal() }, [])

  useEffect(() => {
    if (cache.has(item.id)) return
    const ctrl = new AbortController()
    setError('')
    getPlan(profile, item, ctrl.signal)
      .then((p) => { cache.set(item.id, p); setPlan(p) })
      .catch((e) => { if (!ctrl.signal.aborted) setError(e.message) })
    return () => ctrl.abort()
  }, [item, profile, cache, attempt])

  const tasks = (plan?.checklist || []).map((c) => ({ label: text(c, 'task', 'title', 'item'), priority: c.priority }))
  const count = tasks.filter((t) => done.includes(t.label)).length
  const apply = safeUrl(item.application_url)

  const copy = async () => {
    const lines = [item.title, plan.summary, '', 'Checklist', ...tasks.map((t) => `[${done.includes(t.label) ? 'x' : ' '}] ${t.label}`),
      '', 'Timeline', ...plan.timeline.map((m) => `${text(m, 'date', 'when')} ${text(m, 'label', 'milestone', 'task', 'title')}`),
      '', 'Tips', ...plan.tips.map((t) => `- ${text(t, 'tip', 'text')}`)]
    try { await navigator.clipboard.writeText(lines.join('\n')); setCopied(true) } catch { setCopied(false) }
  }

  return (
    <dialog ref={dialog} onClose={close} onClick={(e) => e.target === dialog.current && close()} aria-label="Action plan"
      className="slide-in m-0 ml-auto h-dvh max-h-none w-full max-w-xl overflow-y-auto border-l-8 border-plan bg-panel text-ink backdrop:bg-black/70">
      <div className="space-y-6 p-6">
        <header>
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-2xl font-bold text-plan">{item.title}</h2>
            <button onClick={close} aria-label="Close"><X /></button>
          </div>
          <p className="text-soft">{deadlineInfo(item.deadline).label}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {apply && <a href={apply} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-plan px-4 py-2 font-bold text-ground">Apply Now</a>}
            {plan && hasDate(item.deadline) && <button onClick={() => downloadCalendar(item.title, [{ date: item.deadline, title: `Deadline: ${item.title}`, note: apply }, ...plan.timeline.filter((m) => m.date !== item.deadline).map((m) => ({ date: m.date, title: `${text(m, 'label', 'milestone', 'task', 'title')}: ${item.title}`, note: text(m, 'description', 'details') }))])} className="rounded-lg border border-line px-4 py-2 font-bold">Add to calendar</button>}
            {plan && <button onClick={copy} className="inline-flex items-center gap-2 rounded-lg border border-line px-4 py-2 font-bold">{copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copied' : 'Copy plan'}</button>}
          </div>
        </header>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-400 p-4">
            <p>{error}</p>
            <button onClick={() => setAttempt((a) => a + 1)} className="mt-2 rounded-lg bg-ink px-4 py-2 font-bold text-ground">Retry</button>
          </div>
        )}

        {!plan && !error && (
          <div role="status" className="animate-pulse space-y-3">
            <p className="text-soft">Writing your action plan...</p>
            {[90, 70, 100, 100, 60, 80].map((w, i) => <div key={i} className="h-5 rounded bg-line" style={{ width: `${w}%` }} />)}
          </div>
        )}

        {plan && (
          <>
            <p className="text-lg">{plan.summary}</p>

            <section>
              <h3 className="text-xl font-bold">Checklist, {count} of {tasks.length} done</h3>
              <div className="mt-2 h-2 rounded-full bg-line"><div className="h-full rounded-full bg-plan transition-all" style={{ width: `${(100 * count) / (tasks.length || 1)}%` }} /></div>
              <ul className="mt-2 space-y-2">
                {tasks.map((t, i) => {
                  const on = done.includes(t.label)
                  return (
                    <li key={i}>
                      <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-ground p-3">
                        <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-plan" checked={on}
                          onChange={() => onToggle(t.label, tasks.length)} />
                        <span className={`flex-1 ${on ? 'text-soft line-through' : ''}`}>{t.label}</span>
                        {t.priority && <span className={`rounded px-2 text-sm font-bold text-ground ${PRIORITY[String(t.priority).toLowerCase()] || 'bg-slate-300'}`}>{t.priority}</span>}
                      </label>
                    </li>
                  )
                })}
              </ul>
            </section>

            <section>
              <h3 className="mb-3 text-xl font-bold">Timeline to deadline</h3>
              <ol className="ml-2 border-l-2 border-plan">
                {plan.timeline.map((m, i) => (
                  <li key={i} className="relative pb-4 pl-5">
                    <span className="absolute -left-[7px] top-1.5 size-3 rounded-full bg-plan" />
                    <p className="text-sm font-bold text-plan">{text(m, 'date', 'when')}</p>
                    <p className="font-bold">{text(m, 'label', 'milestone', 'task', 'title')}</p>
                    <p className="text-soft">{text(m, 'description', 'details')}</p>
                  </li>
                ))}
              </ol>
            </section>

            {plan.tips.length > 0 && (
              <section className="rounded-xl bg-plan p-4 text-ground">
                <h3 className="text-xl font-bold">Pro tips</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5">{plan.tips.map((t, i) => <li key={i}>{text(t, 'tip', 'text')}</li>)}</ul>
              </section>
            )}
          </>
        )}
      </div>
    </dialog>
  )
}
