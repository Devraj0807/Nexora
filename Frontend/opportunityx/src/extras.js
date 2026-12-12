const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1')
const day = (raw) => /^(\d{4})-(\d{2})-(\d{2})/.exec(raw || '')?.slice(1, 4).join('')
export const hasDate = (raw) => Boolean(day(raw))

// events: [{ date: 'YYYY-MM-DD', title, note }]
export function downloadCalendar(name, events) {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')
  const body = events.filter((e) => day(e.date)).map((e, i) => {
    const d = day(e.date)
    const next = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6) + 1)).toISOString().slice(0, 10).replace(/-/g, '')
    return ['BEGIN:VEVENT', `UID:${Date.now()}-${i}@opportunityx`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`,
      `SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(e.note)}`, 'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', 'END:VALARM', 'END:VEVENT'].join('\r\n')
  })
  const file = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OpportunityX//EN', ...body, 'END:VCALENDAR'].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([file], { type: 'text/calendar' }))
  a.download = `${name.replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 60) || 'deadline'}.ics`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export function celebrate() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const colors = ['#c4a7ff', '#52e0f0', '#ff8fab', '#ffd166', '#4ade80']
  for (let i = 0; i < 90; i++) {
    const p = document.createElement('i')
    p.style.cssText = `position:fixed;top:-12px;left:${Math.random() * 100}vw;width:9px;height:14px;z-index:60;pointer-events:none;background:${colors[i % 5]}`
    document.body.append(p)
    p.animate([{ transform: 'none' }, { transform: `translate(${Math.random() * 200 - 100}px,105vh) rotate(${Math.random() * 900}deg)` }],
      { duration: 1400 + Math.random() * 1200, easing: 'ease-in' }).onfinish = () => p.remove()
  }
}
