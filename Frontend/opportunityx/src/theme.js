import { Briefcase, CheckCircle2, Clock, Flame, GraduationCap, HandCoins, Rocket, Sparkles, Trophy } from 'lucide-react'

const CATEGORY = {
  hackathon: { color: '#ff8fab', Icon: Trophy },
  internship: { color: '#52e0f0', Icon: Briefcase },
  scholarship: { color: '#c4a7ff', Icon: GraduationCap },
  grant: { color: '#5eead4', Icon: HandCoins },
  'startup program': { color: '#ffb266', Icon: Rocket },
}
export const categoryStyle = (c) => CATEGORY[String(c || '').toLowerCase()] || { color: '#b9bde6', Icon: Sparkles }

export const STATUS = {
  pending: { label: 'Pending', color: '#ffd166', Icon: Clock, hint: 'Saved for later. Press Track on any result.' },
  working: { label: 'Working', color: '#52e0f0', Icon: Flame, hint: 'Applications you are preparing now.' },
  completed: { label: 'Completed', color: '#4ade80', Icon: CheckCircle2, hint: 'Move cards here once you have applied.' },
}
