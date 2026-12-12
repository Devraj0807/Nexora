import { useState } from 'react'
import { Code2, FlaskConical, Radar, Rocket, X } from 'lucide-react'
import { CATEGORIES } from '../utils'

const PRESETS = [
  { name: 'AI/ML student', Icon: Code2, skills: ['Python', 'React', 'AI/ML'], interests: ['AI/ML'], categories: ['Hackathon', 'Internship'] },
  { name: 'Early-stage founder', Icon: Rocket, skills: ['LLM Agents', 'SaaS', 'Go-to-Market'], interests: ['SaaS'], categories: ['Grant', 'Startup Program'] },
  { name: 'Research & scholarships', Icon: FlaskConical, skills: ['Data Science'], interests: ['Climate Tech'], categories: ['Scholarship', 'Grant'] },
]

function Tags({ label, value, onChange, draft, setDraft }) {
  const add = () => {
    const next = draft.split(',').map((s) => s.trim()).filter((s) => s && !value.includes(s))
    if (next.length) onChange([...value, ...next])
    setDraft('')
  }
  return (
    <div>
      <label className="mb-1 block font-bold" htmlFor={label}>{label}</label>
      {value.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {value.map((t) => (
            <li key={t} className="flex items-center gap-1 rounded-md bg-profile px-2 py-1 text-sm font-bold text-ground">
              {t}
              <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))}><X size={14} /></button>
            </li>
          ))}
        </ul>
      )}
      <input id={label} className="field" value={draft} placeholder="Type, then press Enter or comma"
        onChange={(e) => setDraft(e.target.value)} onBlur={add}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add() } }} />
    </div>
  )
}

export default function ProfilePanel({ form, setForm, onSubmit, onCancel, running }) {
  const [skillDraft, setSkillDraft] = useState('')
  const [interestDraft, setInterestDraft] = useState('')
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const merge = (list, draft) => [...new Set([...list, ...draft.split(',').map((s) => s.trim()).filter(Boolean)])]
  const skills = merge(form.skills, skillDraft)
  const interests = merge(form.interests, interestDraft)
  const ready = form.categories.length > 0 && (skills.length || interests.length)

  const submit = (e) => {
    e.preventDefault()
    if (ready && !running) onSubmit({ ...form, skills, interests })
  }

  return (
    <form onSubmit={submit} className="glass space-y-5 p-5">
      <h2 className="text-2xl font-bold text-profile">Your profile</h2>

      <div className="grid gap-2">
        {PRESETS.map(({ name, Icon, ...p }) => (
          <button key={name} type="button" onClick={() => { set(p); setSkillDraft(''); setInterestDraft('') }}
            className="flex items-center gap-3 rounded-lg border border-line px-3 py-2 text-left font-bold hover:border-profile hover:bg-ground">
            <Icon size={20} className="text-profile" /> {name}
          </button>
        ))}
      </div>

      <Tags label="Skills" value={form.skills} onChange={(skills) => set({ skills })} draft={skillDraft} setDraft={setSkillDraft} />
      <Tags label="Interests" value={form.interests} onChange={(interests) => set({ interests })} draft={interestDraft} setDraft={setInterestDraft} />

      <fieldset>
        <legend className="mb-2 font-bold">Looking for</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => {
            const on = form.categories.includes(c)
            return (
              <button key={c} type="button" aria-pressed={on}
                onClick={() => set({ categories: on ? form.categories.filter((x) => x !== c) : [...form.categories, c] })}
                className={`rounded-full border px-3 py-1 text-sm font-bold ${on ? 'border-profile bg-profile text-ground' : 'border-line text-soft'}`}>
                {c}
              </button>
            )
          })}
        </div>
      </fieldset>

      <div className="space-y-2">
        {[['remote_only', 'Remote only'], ['paid_only', 'Paid or prize only']].map(([key, text]) => (
          <label key={key} className="flex items-center justify-between">
            {text}
            <input type="checkbox" className="size-5 accent-profile" checked={form[key]} onChange={(e) => set({ [key]: e.target.checked })} />
          </label>
        ))}
        <input className="field" aria-label="Location" placeholder="Location, e.g. India" value={form.location} onChange={(e) => set({ location: e.target.value })} />
      </div>

      <div>
        <label htmlFor="urls" className="mb-1 block font-bold">Pages to inspect (optional)</label>
        <textarea id="urls" rows={2} className="field" placeholder="Paste live URLs, one per line" value={form.urls} onChange={(e) => set({ urls: e.target.value })} />
      </div>

      {running ? (
        <button type="button" onClick={onCancel} className="w-full rounded-xl border-2 border-scan py-3 font-bold text-scan">Stop search</button>
      ) : (
        <button type="submit" disabled={!ready} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-scan to-profile px-3 py-3 font-bold text-ground hover:brightness-110 disabled:opacity-40">
          <Radar size={20} className="shrink-0" /> Discover Opportunities (Live via TinyFish)
        </button>
      )}
      {!ready && <p className="text-sm text-soft">Pick a preset, or add a skill or interest and one category.</p>}
    </form>
  )
}
