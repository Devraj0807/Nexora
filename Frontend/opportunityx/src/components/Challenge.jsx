import { useState } from 'react'
import { Zap } from 'lucide-react'

export default function Challenge({ onRun }) {
  const [url, setUrl] = useState('')
  return (
    <form onSubmit={(e) => { e.preventDefault(); onRun(url.trim()) }} className="glass border-2 !border-plan p-6">
      <h2 className="flex items-center gap-2 text-2xl font-extrabold text-plan"><Zap /> Challenge us: paste any opportunity page</h2>
      <p className="text-soft">TinyFish will read it live and rank what it finds.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input type="url" required pattern="https?://.+" aria-label="Page address" className="field min-w-0 flex-1" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className="rounded-lg bg-plan px-5 py-2 font-bold text-ground">Scan this page</button>
      </div>
    </form>
  )
}
