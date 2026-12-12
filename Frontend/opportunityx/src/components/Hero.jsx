import { categoryStyle } from '../theme'
import { CATEGORIES } from '../utils'

const STEPS = [
  ['Pick a profile', 'One click on a preset, or add your own skills.', '#c4a7ff'],
  ['TinyFish scans the live web', 'Then check every source it read.', '#52e0f0'],
  ['Get ranked matches', 'Each one links to where it was found.', '#ff8fab'],
  ['Plan and track', 'Move each one from pending to completed.', '#ffd166'],
]

export default function Hero() {
  return (
    <section className="space-y-5">
      <div className="glass grid items-center gap-6 overflow-hidden p-8 md:grid-cols-[1fr_auto]">
        <div>
          <h2 className="text-4xl font-extrabold leading-tight lg:text-6xl">Your next big break is already online</h2>
          <p className="mt-4 max-w-md text-lg text-soft">Tell OpportunityX what you can do. It searches live pages and ranks what fits you.</p>
        </div>
        {/* The radar: each category circling the scan */}
        <div aria-hidden className="relative mx-auto size-72">
          {[0, 12, 24].map((i) => <div key={i} className="absolute rounded-full border border-scan/30" style={{ inset: `${i * 4}px` }} />)}
          <div className="sweep absolute inset-6 rounded-full opacity-40" style={{ background: 'conic-gradient(transparent 250deg, var(--color-scan))' }} />
          <div className="absolute inset-24 rounded-full bg-gradient-to-br from-profile to-feed" />
          <div className="orbit absolute inset-0">
            {CATEGORIES.map((c, i) => {
              const { color, Icon } = categoryStyle(c)
              const a = (i / CATEGORIES.length) * Math.PI * 2
              return (
                <div key={c} className="absolute -ml-6 -mt-6 size-12" style={{ left: `${50 + 42 * Math.cos(a)}%`, top: `${50 + 42 * Math.sin(a)}%` }}>
                  <div className="counter-orbit grid size-12 place-items-center rounded-2xl text-ground" style={{ background: color }}><Icon /></div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {STEPS.map(([title, body, color], i) => (
          <li key={title} className="glass card-lift p-5" style={{ '--accent': color }}>
            <span className="grid size-10 place-items-center rounded-full font-display text-xl font-extrabold text-ground" style={{ background: color }}>{i + 1}</span>
            <h3 className="mt-3 text-lg font-bold leading-snug">{title}</h3>
            <p className="text-soft">{body}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
