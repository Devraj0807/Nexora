// The ONE file to edit if the backend contract in PRD_BACKEND.md differs.
const BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '')

async function post(path, body, { signal, timeoutMs }) {
  const timeout = AbortSignal.timeout(timeoutMs)
  let res
  try {
    res = await fetch(BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch (e) {
    if (signal?.aborted) throw e
    if (timeout.aborted) throw new Error(`No reply after ${timeoutMs / 1000} seconds. Try again, or use fewer custom URLs.`)
    throw new Error(`Can't reach the backend at ${BASE}. Check that it is running and allows this origin (CORS).`)
  }
  if (!res.ok) throw new Error(`The backend returned error ${res.status} for ${path}. Check its logs, then retry.`)
  return res.json()
}

// Scraped links are untrusted: only let http(s) through.
export const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : null)

export async function discover(profile, signal) {
  const data = await post('/api/discover', profile, { signal, timeoutMs: 180000 })
  if (!Array.isArray(data.opportunities)) throw new Error('The backend reply has no "opportunities" list. Check the JSON contract in src/api.js.')
  return {
    opportunities: data.opportunities.map((o) => ({ ...o, id: String(o.id ?? `${o.source_url}|${o.title}|${o.organizer}`) })),
    sources: data.sources_checked || [],
    durationMs: data.duration_ms,
  }
}

export async function getPlan(profile, opportunity, signal) {
  const data = await post('/api/plan', { profile, opportunity }, { signal, timeoutMs: 90000 })
  return {
    summary: data.summary || '',
    checklist: data.checklist || [],
    timeline: data.timeline || [],
    tips: data.tips || [],
  }
}

export async function chatWithAI({ message, history, profile, opportunities }, signal) {
  const data = await post('/api/chat', { message, history, profile, opportunities }, { signal, timeoutMs: 180000 })
  return {
    reply: data.reply || 'No response received.',
    recommendedIds: Array.isArray(data.recommended_ids) ? data.recommended_ids : [],
    discovered: data.discovered
      ? {
          opportunities: (data.discovered.opportunities || []).map((o) => ({
            ...o,
            id: String(o.id ?? `${o.source_url}|${o.title}|${o.organizer}`),
          })),
          sources: data.discovered.sources_checked || [],
          durationMs: data.discovered.duration_ms,
        }
      : null,
  }
}
