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

export async function discover(profile, signal, onEvent) {
  const timeout = AbortSignal.timeout(180000)
  let res
  try {
    res = await fetch(BASE + '/api/discover/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch (e) {
    if (signal?.aborted) throw e
    if (timeout.aborted) throw new Error('No reply after 180 seconds. Try again, or use fewer custom URLs.')
    throw new Error(`Can't reach the backend at ${BASE}. Check that it is running and allows this origin (CORS).`)
  }
  if (!res.ok) throw new Error(`The backend returned error ${res.status} for /api/discover/stream. Check its logs, then retry.`)
  if (!res.body) throw new Error('Streaming is unavailable in this browser.')

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let finalData = null

  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const parts = buffer.split('\n\n')
    buffer = parts.pop() || ''

    for (const part of parts) {
      const line = part.split('\n').find((l) => l.startsWith('data:'))
      if (!line) continue
      let ev
      try {
        ev = JSON.parse(line.slice(5).trim())
      } catch {
        continue
      }
      if (ev.type === 'FATAL_ERROR') {
        throw new Error(ev.error || 'TinyFish discovery failed.')
      }
      if (ev.type === 'RESULT') {
        finalData = ev.data
      } else if (onEvent) {
        onEvent(ev)
      }
    }
  }

  if (!finalData || !Array.isArray(finalData.opportunities)) {
    throw new Error('The backend stream ended without a valid result. Check backend logs and retry.')
  }

  return {
    opportunities: finalData.opportunities.map((o) => ({
      ...o,
      id: String(o.id ?? `${o.source_url}|${o.title}|${o.organizer}`),
    })),
    sources: finalData.sources_checked || [],
    durationMs: finalData.duration_ms,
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
