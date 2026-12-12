import { useEffect, useRef, useState } from 'react'
import { ListChecks, MessageSquare, Minus, Send, Sparkles } from 'lucide-react'
import { chatWithAI } from '../api'

const QUICK_PROMPTS = [
  'Best match for me?',
  'Soonest deadlines?',
  'Highest rewards?',
]

export default function ChatWidget({ profile, opportunities, onOpenPlan, onDiscovered }) {
  const [minimized, setMinimized] = useState(true)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: 'Hi! Ask me anything about your live TinyFish results—deadlines, eligibility, rewards, or top matches.',
      recommendedIds: [],
    },
  ])
  const scrollRef = useRef(null)
  const oppMap = new Map(opportunities.map((o) => [o.id, o]))

  useEffect(() => {
    if (!minimized && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, minimized, sending])

  const send = async (text) => {
    const trimmed = text.trim()
    if (!trimmed || sending) return

    const history = messages.slice(-6).map((m) => ({ role: m.role, content: m.content }))
    setMessages((prev) => [...prev, { role: 'user', content: trimmed, recommendedIds: [] }])
    setInput('')
    setSending(true)

    try {
      const res = await chatWithAI({
        message: trimmed,
        history,
        profile,
        opportunities,
      })
      if (res.discovered && onDiscovered) {
        onDiscovered(res.discovered)
      }
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: res.reply, recommendedIds: res.recommendedIds },
      ])
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: e.message || 'Could not reach AI assistant.', recommendedIds: [] },
      ])
    } finally {
      setSending(false)
    }
  }

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        aria-label="Open OpportunityX AI chat"
        className="glass fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-full border border-scan/40 px-4 py-3 font-bold shadow-2xl transition hover:scale-105 hover:border-scan"
      >
        <span className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-scan to-profile text-ground">
          <Sparkles size={16} />
        </span>
        <span>AI Chat</span>
        {opportunities.length > 0 && (
          <span className="rounded-full bg-scan px-2 py-0.5 text-xs font-extrabold text-ground">
            {opportunities.length}
          </span>
        )}
      </button>
    )
  }

  return (
    <aside
      aria-label="OpportunityX AI chat"
      className="glass fixed bottom-5 right-5 z-50 flex h-[480px] max-h-[75vh] w-[370px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden border border-scan/30 shadow-2xl"
    >
      <header className="flex items-center justify-between gap-2 border-b border-white/10 bg-panel/90 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-xl bg-gradient-to-br from-scan to-profile text-ground">
            <MessageSquare size={16} />
          </span>
          <div>
            <h2 className="text-sm font-extrabold leading-tight">OpportunityX AI</h2>
            <p className="text-xs text-soft">
              {opportunities.length > 0
                ? `${opportunities.length} live opportunities in context`
                : 'Ready to help with your scan'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMinimized(true)}
          aria-label="Minimize AI chat"
          title="Minimize"
          className="rounded-lg p-1.5 text-soft transition hover:bg-white/10 hover:text-ink"
        >
          <Minus size={18} />
        </button>
      </header>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3.5 text-sm">
        {messages.map((m, i) => (
          <div key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[88%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                m.role === 'user'
                  ? 'bg-scan font-semibold text-ground'
                  : 'border border-white/10 bg-ground/80 text-ink'
              }`}
            >
              {m.content}
            </div>
            {m.recommendedIds?.length > 0 && (
              <div className="mt-1.5 flex max-w-[92%] flex-wrap gap-1.5">
                {m.recommendedIds.map((id) => {
                  const opp = oppMap.get(id)
                  if (!opp) return null
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onOpenPlan(opp)}
                      className="inline-flex items-center gap-1 rounded-lg border border-plan/50 bg-plan/15 px-2.5 py-1 text-xs font-bold text-plan transition hover:bg-plan hover:text-ground"
                    >
                      <ListChecks size={13} />
                      <span className="max-w-[200px] truncate">{opp.title}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        ))}
        {sending && (
          <div className="inline-block rounded-2xl border border-white/10 bg-ground/80 px-3.5 py-2 text-xs text-soft animate-pulse">
            {opportunities.length === 0 ? 'Scanning live web via TinyFish (~45–60s)...' : 'Thinking...'}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5 border-t border-white/10 px-3 pt-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => send(q)}
            className="rounded-full border border-line bg-ground/60 px-2.5 py-1 text-xs text-soft transition hover:border-scan hover:text-ink disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          send(input)
        }}
        className="flex items-center gap-2 p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about deadlines, rewards, fit..."
          aria-label="Message OpportunityX AI"
          className="field text-sm"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label="Send message"
          className="grid size-9 shrink-0 place-items-center rounded-lg bg-scan text-ground transition hover:opacity-90 disabled:opacity-40"
        >
          <Send size={16} />
        </button>
      </form>
    </aside>
  )
}
