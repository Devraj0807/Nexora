import { Crown, ListChecks } from 'lucide-react'
import { deadlineInfo } from '../utils'

export default function Highlights({ items, onPlan }) {
  if (!items.length) return null
  const best = [...items].sort((a, b) => b.match_score - a.match_score)[0]
  const stats = [
    ['Found live', items.length, '#52e0f0'],
    ['Strong matches', items.filter((o) => o.match_score >= 80).length, '#4ade80'],
    ['Close within 7 days', items.filter((o) => { const d = deadlineInfo(o.deadline).days; return d != null && d >= 0 && d <= 7 }).length, '#ffd166'],
  ]
  return (
    <section className="space-y-3">
      <dl className="grid grid-cols-3 gap-3">
        {stats.map(([label, value, color]) => (
          <div key={label} className="glass flex flex-col-reverse p-4">
            <dt className="text-soft">{label}</dt>
            <dd className="font-display text-4xl font-extrabold" style={{ color }}>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center gap-4 rounded-3xl bg-gradient-to-r from-plan via-feed to-profile p-5 text-ground">
        <Crown size={40} />
        <div className="min-w-0 flex-1">
          <p className="font-bold">Your best match, {Math.round(best.match_score)}%</p>
          <h2 className="text-2xl font-extrabold break-words">{best.title}</h2>
          <p>{deadlineInfo(best.deadline).label}</p>
        </div>
        <button onClick={() => onPlan(best)} className="flex items-center gap-2 rounded-xl bg-ground px-4 py-3 font-bold text-ink"><ListChecks size={18} /> Plan this one</button>
      </div>
    </section>
  )
}
