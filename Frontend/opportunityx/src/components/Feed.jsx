import { useState } from 'react'
import { CalendarClock, ExternalLink, ListChecks, Plus, Search, SearchX } from 'lucide-react'
import { safeUrl } from '../api'
import { downloadCalendar, hasDate } from '../extras'
import { CATEGORIES, deadlineInfo } from '../utils'
import { categoryStyle, STATUS } from '../theme'

function Score({ value }) {
  const n = Math.max(0, Math.min(100, Math.round(Number(value) || 0)))
  const color = n >= 80 ? '#34d399' : n >= 60 ? '#fbbf24' : '#94a3b8'
  return (
    <div className="grid size-20 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(${color} ${n}%, var(--color-line) 0)` }}>
      <div className="grid size-16 place-items-center rounded-full bg-panel text-center leading-none">
        <span className="font-display text-xl font-bold" style={{ color }}>{n}%<small className="block font-sans text-xs text-soft">Match</small></span>
      </div>
    </div>
  )
}

function Card({ item, skills, status, onTrack, onPlan, onOpenTracker }) {
  const { color, Icon } = categoryStyle(item.category)
  const due = deadlineInfo(item.deadline)
  const words = ` ${[item.title, item.eligibility].join(' ').toLowerCase().replace(/[^a-z0-9+#]+/g, ' ')} `
  const hits = skills.filter((s) => words.includes(` ${s.toLowerCase().replace(/[^a-z0-9+#]+/g, ' ')} `))
  const urgent = due.days != null && due.days >= 0 && due.days <= 7
  const apply = safeUrl(item.application_url)
  const source = safeUrl(item.source_url)
  const link = 'inline-flex items-center gap-1.5 rounded-lg px-4 py-2 font-bold'
  return (
    <article className="glass card-lift relative flex flex-col overflow-hidden p-5" style={{ '--accent': color }}>
      <Icon aria-hidden size={150} className="pointer-events-none absolute -right-8 -top-8 opacity-10" style={{ color }} />
      <div className="flex gap-4">
        <Score value={item.match_score} />
        <div className="min-w-0 flex-1">
          <h3 className="text-xl font-bold leading-snug break-words">{item.title}</h3>
          <p className="text-soft">{item.organizer}</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-sm font-bold">
        <span className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-ground" style={{ background: color }}><Icon size={14} /> {item.category}</span>
        <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 ${urgent ? 'border-plan text-plan' : 'border-line text-soft'}`}>
          <CalendarClock size={14} /> {due.label}
        </span>
      </div>

      {item.match_reason && <p className="mt-3 rounded-lg bg-white/5 p-3">{item.match_reason}</p>}
      {hits.length > 0 && <p className="mt-3 text-sm text-emerald-300">Your skills named in this listing: <strong>{hits.join(', ')}</strong></p>}
      <dl className="mt-3 flex-1 space-y-2 text-sm">
        {item.eligibility && <div><dt className="font-bold text-soft">Eligibility</dt><dd className="line-clamp-3">{item.eligibility}</dd></div>}
        {item.reward && <div><dt className="font-bold text-soft">Reward</dt><dd>{item.reward}</dd></div>}
      </dl>

      <div className="mt-4 flex flex-wrap gap-2">
        {status ? (
          <button onClick={onOpenTracker} className={link} style={{ color: STATUS[status].color, boxShadow: `inset 0 0 0 2px ${STATUS[status].color}` }}>In {STATUS[status].label}</button>
        ) : (
          <button onClick={onTrack} className={`${link} bg-feed text-ground`}><Plus size={18} /> Track</button>
        )}
        {hasDate(item.deadline) && <button onClick={() => downloadCalendar(item.title, [{ date: item.deadline, title: `Deadline: ${item.title}`, note: apply || source }])} className={`${link} border border-line`}><CalendarClock size={18} /> Add to calendar</button>}
        <button onClick={onPlan} className={`${link} bg-plan text-ground`}><ListChecks size={18} /> Generate Action Plan</button>
        {apply && <a href={apply} target="_blank" rel="noopener noreferrer" className={`${link} bg-ink text-ground`}>Apply Now</a>}
        {source && <a href={source} target="_blank" rel="noopener noreferrer" className={`${link} border border-scan text-scan`}>Source <ExternalLink size={15} /></a>}
      </div>
    </article>
  )
}

export default function Feed({ items, skills, tracked, onTrack, onPlan, onOpenTracker }) {
  const [tab, setTab] = useState('All')
  const [sort, setSort] = useState('match')
  const [query, setQuery] = useState('')

  const statusOf = new Map(tracked.map((t) => [t.id, t.status]))
  const inTab = (o, t) => t === 'All' || (o.category || '').toLowerCase() === t.toLowerCase()
  const q = query.trim().toLowerCase()
  const rank = (o) => {
    const d = deadlineInfo(o.deadline).days
    return d == null ? 1e6 : d < 0 ? 2e6 : d
  }
  const shown = items
    .filter((o) => inTab(o, tab))
    .filter((o) => !q || [o.title, o.organizer, o.eligibility].join(' ').toLowerCase().includes(q))
    .sort((a, b) => (sort === 'match' ? b.match_score - a.match_score : rank(a) - rank(b)))

  return (
    <section className="space-y-4">
      <div className="glass space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="mr-auto text-2xl font-bold text-feed">{shown.length} {shown.length === 1 ? 'opportunity' : 'opportunities'}</h2>
          <label className="relative">
            <Search size={16} className="absolute left-3 top-3 text-soft" />
            <input className="field !pl-9" aria-label="Search results" placeholder="Search title, organizer, eligibility" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <select aria-label="Sort by" className="field !w-auto" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="match">Highest Match Score</option>
            <option value="deadline">Soonest Deadline</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          {['All', ...CATEGORIES].map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}
              className={`rounded-lg px-3 py-1.5 text-sm font-bold ${tab === t ? 'bg-feed text-ground' : 'bg-ground text-soft'}`}>
              {t} ({items.filter((o) => inTab(o, t)).length})
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="glass flex flex-col items-center gap-3 p-10 text-center text-soft">
          <SearchX size={40} className="text-feed" />
          <p>{items.length === 0 ? 'No opportunities found. Try more categories, turn off a preference, or add a page to inspect.' : 'Nothing here. Change the tab or clear the search.'}</p>
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {shown.map((o) => (
            <Card key={o.id} item={o} skills={skills} status={statusOf.get(o.id)} onTrack={() => onTrack(o)} onPlan={() => onPlan(o)} onOpenTracker={onOpenTracker} />
          ))}
        </div>
      )}
    </section>
  )
}
