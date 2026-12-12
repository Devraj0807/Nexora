import { useState } from 'react'
import { ArrowLeft, ArrowRight, CalendarClock, ExternalLink, ListChecks, Plus, Trash2 } from 'lucide-react'
import { safeUrl } from '../api'
import { categoryStyle, STATUS } from '../theme'
import { CATEGORIES, deadlineInfo } from '../utils'

const ORDER = Object.keys(STATUS)

function Ticket({ entry, onMove, onRemove, onPlan }) {
  const { item, status, done, total } = entry
  const { color, Icon } = categoryStyle(item.category)
  const i = ORDER.indexOf(status)
  const source = safeUrl(item.source_url)
  const btn = 'grid size-9 place-items-center rounded-lg bg-white/10 hover:bg-white/20'
  return (
    <li draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', entry.id)}
      className="card-lift cursor-grab rounded-2xl border border-white/10 bg-ground/80 p-4 active:cursor-grabbing" style={{ '--accent': color }}>
      <p className="flex items-center gap-1 text-sm font-bold" style={{ color }}><Icon size={15} /> {item.category}</p>
      <h3 className="mt-1 text-lg font-bold leading-snug break-words">{item.title}</h3>
      <p className="text-sm text-soft">{item.organizer}</p>
      <p className="mt-2 flex items-center gap-1 text-sm text-soft"><CalendarClock size={14} /> {deadlineInfo(item.deadline).label}</p>
      {total > 0 && (
        <div className="mt-2">
          <p className="text-sm">{done.length} of {total} tasks done</p>
          <div className="mt-1 h-2 rounded-full bg-line"><div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, (100 * done.length) / total)}%`, background: STATUS[status].color }} /></div>
        </div>
      )}
      <div className="mt-3 flex items-center gap-2">
        {i > 0 && <button className={btn} aria-label={`Move to ${STATUS[ORDER[i - 1]].label}`} title={`Move to ${STATUS[ORDER[i - 1]].label}`} onClick={() => onMove(entry.id, ORDER[i - 1])}><ArrowLeft size={17} /></button>}
        {i < 2 && <button className={btn} aria-label={`Move to ${STATUS[ORDER[i + 1]].label}`} title={`Move to ${STATUS[ORDER[i + 1]].label}`} onClick={() => onMove(entry.id, ORDER[i + 1])}><ArrowRight size={17} /></button>}
        <button className={btn} aria-label="Open action plan" title="Open action plan" onClick={() => onPlan(item)}><ListChecks size={17} /></button>
        {source && <a className={btn} href={source} target="_blank" rel="noopener noreferrer" aria-label="Open source" title="Open source"><ExternalLink size={17} /></a>}
        <button className={`${btn} ml-auto text-rose-300`} aria-label="Remove from tracker" title="Remove from tracker" onClick={() => onRemove(entry.id)}><Trash2 size={17} /></button>
      </div>
    </li>
  )
}

export default function Tracker({ tracked, onMove, onRemove, onPlan, onAddTask }) {
  const [over, setOver] = useState(null)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState(CATEGORIES[0] || 'Hackathon')
  const [deadline, setDeadline] = useState('')
  const [organizer, setOrganizer] = useState('')
  const [url, setUrl] = useState('')
  const completed = tracked.filter((t) => t.status === 'completed').length
  const percent = tracked.length ? Math.round((100 * completed) / tracked.length) : 0

  const submitTask = (e) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle || !onAddTask) return
    onAddTask({
      title: cleanTitle,
      category,
      deadline: deadline || null,
      organizer: organizer.trim() || 'Upcoming Task',
      application_url: url.trim(),
    })
    setTitle('')
    setDeadline('')
    setOrganizer('')
    setUrl('')
  }

  return (
    <section className="space-y-5">
      <div className="glass flex flex-wrap items-center gap-6 p-6">
        <div className="grid size-24 place-items-center rounded-full" style={{ background: `conic-gradient(#4ade80 ${percent}%, var(--color-line) 0)` }}>
          <span className="grid size-18 place-items-center rounded-full bg-panel font-display text-2xl font-bold">{percent}%</span>
        </div>
        <div className="mr-auto">
          <h2 className="text-3xl font-extrabold">Application tracker</h2>
          <p className="text-soft">{completed} of {tracked.length} completed. Drag cards between columns or use the arrows.</p>
        </div>
      </div>

      <form onSubmit={submitTask} className="glass grid gap-3 p-4 md:grid-cols-[minmax(0,2fr)_160px_160px_minmax(0,1.2fr)_auto] md:items-end">
        <label className="block text-sm font-bold text-soft">
          Upcoming task or opportunity
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Polish pitch deck for PromptWars"
            className="field mt-1 font-normal"
          />
        </label>
        <label className="block text-sm font-bold text-soft">
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="field mt-1 font-normal">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="block text-sm font-bold text-soft">
          Deadline
          <input
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            className="field mt-1 font-normal"
          />
        </label>
        <label className="block text-sm font-bold text-soft">
          Note / Link (optional)
          <input
            type="text"
            value={organizer || url}
            onChange={(e) => {
              const v = e.target.value
              if (/^https?:\/\//i.test(v.trim())) { setUrl(v); setOrganizer('') }
              else { setOrganizer(v); setUrl('') }
            }}
            placeholder="Organizer or https://..."
            className="field mt-1 font-normal"
          />
        </label>
        <button
          type="submit"
          disabled={!title.trim()}
          className="inline-flex h-[42px] items-center justify-center gap-1.5 rounded-lg bg-plan px-4 font-bold text-ground transition hover:opacity-90 disabled:opacity-40"
        >
          <Plus size={18} /> Add to Pending
        </button>
      </form>

      <div className="grid items-start gap-4 md:grid-cols-3">
        {Object.entries(STATUS).map(([key, { label, color, Icon, hint }]) => {
          const list = tracked.filter((t) => t.status === key)
          return (
            <div key={key} data-column={key} className="glass min-h-64 p-3 transition-colors"
              style={{ borderTop: `6px solid ${color}`, background: over === key ? `${color}22` : undefined }}
              onDragOver={(e) => { e.preventDefault(); setOver(key) }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null) }}
              onDrop={(e) => { e.preventDefault(); setOver(null); onMove(e.dataTransfer.getData('text/plain'), key) }}>
              <h2 className="flex items-center gap-2 px-1 pb-3 text-2xl font-bold" style={{ color }}>
                <Icon /> {label}
                <span className="ml-auto rounded-full px-3 text-base text-ground" style={{ background: color }}>{list.length}</span>
              </h2>
              <ul className="space-y-3">
                {list.map((t) => <Ticket key={t.id} entry={t} onMove={onMove} onRemove={onRemove} onPlan={onPlan} />)}
              </ul>
              {list.length === 0 && <p className="rounded-2xl border border-dashed border-line p-6 text-center text-soft">{hint}</p>}
            </div>
          )
        })}
      </div>
    </section>
  )
}
