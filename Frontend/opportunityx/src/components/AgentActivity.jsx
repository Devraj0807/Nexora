import { useEffect, useState } from 'react'
import { CheckCircle2, ChevronDown, ExternalLink, XCircle } from 'lucide-react'
import { safeUrl } from '../api'

function Elapsed() {
  const [s, setS] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setS((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [])
  return <span className="font-display text-4xl font-bold tabular-nums text-scan">{s}s</span>
}

export default function AgentActivity({ running, run, liveSources = {} }) {
  const [open, setOpen] = useState(true)

  if (running) {
    const liveList = Object.values(liveSources)
    return (
      <section aria-live="polite" className="glass space-y-4 p-6">
        <div className="flex items-center gap-5">
          <div aria-hidden className="relative size-16 shrink-0 overflow-hidden rounded-full border-2 border-scan">
            <div className="sweep absolute inset-0 rounded-full" style={{ background: 'conic-gradient(transparent 260deg, var(--color-scan))' }} />
            <div className="absolute inset-4 rounded-full border border-scan/50 bg-panel" />
          </div>
          <div className="flex-1">
            <h2 className="text-2xl font-bold">TinyFish Agent navigating live web sources...</h2>
            <p className="text-soft">
              {liveList.length > 0
                ? `Tracking ${liveList.length} live browser session${liveList.length === 1 ? '' : 's'} in real time.`
                : 'Connecting to TinyFish cloud browsers...'}
            </p>
          </div>
          <Elapsed />
        </div>
        {liveList.length > 0 && (
          <ul className="grid gap-2 md:grid-cols-2">
            {liveList.map((s) => {
              const liveHref = safeUrl(s.streamingUrl)
              const dot =
                s.status === 'success'
                  ? 'bg-emerald-400'
                  : s.status === 'failed'
                    ? 'bg-rose-400'
                    : 'bg-scan animate-pulse'
              return (
                <li key={s.url} className="rounded-xl border border-white/10 bg-ground/80 p-3 text-sm">
                  <div className="flex items-center gap-2">
                    <span className={`size-2.5 shrink-0 rounded-full ${dot}`} />
                    <span className="min-w-0 flex-1 truncate font-bold">{s.url}</span>
                    {liveHref && (
                      <a href={liveHref} target="_blank" rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded bg-scan/20 px-2 py-0.5 text-xs font-bold text-scan hover:bg-scan hover:text-ground">
                        Watch live <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs text-soft">{s.purpose}</p>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    )
  }

  const ok = run.sources.filter((s) => s.status === 'success').length
  const failed = run.sources.length - ok
  return (
    <section className="glass p-4">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <h2 className="text-xl font-bold text-scan">Live scan</h2>
        <span className="flex-1 text-soft">
          {ok} of {run.sources.length} sources read{run.durationMs != null && ` in ${(run.durationMs / 1000).toFixed(1)}s`}
          {failed > 0 && <strong className="text-feed">, {failed} failed</strong>}
        </span>
        <ChevronDown className={open ? 'rotate-180' : ''} />
      </button>
      {open && (
        <ul className="mt-3 grid gap-2 md:grid-cols-2">
          {run.sources.map((s, i) => {
            const good = s.status === 'success'
            const Icon = good ? CheckCircle2 : XCircle
            const href = safeUrl(s.url)
            return (
              <li key={s.url + i} className="flex items-center gap-2 rounded-lg bg-ground px-3 py-2">
                <Icon size={18} className={`shrink-0 ${good ? 'text-emerald-400' : 'text-rose-400'}`} />
                <a href={href ?? undefined} target="_blank" rel="noopener noreferrer" title={s.url} className="min-w-0 flex-1 truncate hover:underline">{s.url}</a>
                <span className="shrink-0 text-sm font-bold">{good ? `${s.count ?? 0} found` : 'failed'}</span>
                {href && <ExternalLink size={14} className="shrink-0 text-soft" />}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
