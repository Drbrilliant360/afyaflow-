import type { Lang } from './i18n'
import { pick } from './i18n'
import { PLACE_LABEL, routineById } from '../data/demo'
import type { TodaySession } from '../store'

/** "Morning mobility", or "10-minute morning mobility" once the duration was changed. */
export function sessionTitle(today: TodaySession, lang: Lang) {
  const r = routineById(today.routineId)
  if (today.minutes === r.minutes) return pick(lang, r.title)
  return lang === 'sw'
    ? `${pick(lang, r.title)} ya dakika ${today.minutes}`
    : `${today.minutes}-minute ${r.title.en.toLowerCase()}`
}
export function sessionMeta(today: TodaySession, lang: Lang, withPlace = false) {
  const r = routineById(today.routineId)
  const parts = [today.start, `${today.minutes} ${lang === 'sw' ? 'dak' : 'min'}`]
  if (withPlace) parts.push(pick(lang, PLACE_LABEL[today.place]))
  parts.push(pick(lang, r.equipment))
  return parts.join(' · ')
}
export const mmss = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`
