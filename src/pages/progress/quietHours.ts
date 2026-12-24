import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface QuietHours { from: string; to: string; setQuiet: (p: Partial<Pick<QuietHours, 'from' | 'to'>>) => void }

export const useQuietHours = create<QuietHours>()(
  persist((set) => ({ from: '21:00', to: '06:00', setQuiet: (p) => set(p) }), { name: 'afyaflow-quiet-hours-v1' }),
)

/** True when a 24h HH:MM time falls inside the quiet window (which may cross midnight). */
export function isQuiet(time: string, from: string, to: string) {
  if (!time || !from || !to || from === to) return false
  return from < to ? time >= from && time < to : time >= from || time < to
}
