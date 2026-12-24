import { CheckCheck, CircleAlert, CircleDashed, CircleCheck, CirclePause, Clock3, ClockAlert, Hourglass, Send, type LucideIcon } from 'lucide-react'
import type { DeliveryStatus, RecoveryStatus } from '../../store'
import type { Bi, Lang } from '../../lib/i18n'
import { pick } from '../../lib/i18n'
import { Pill } from '../../ui'

type Tone = 'neutral' | 'teal' | 'warn' | 'done'

export const DELIVERY: Record<DeliveryStatus, { label: Bi; detail: Bi; icon: LucideIcon; tone: Tone }> = {
  queued: { label: { en: 'Queued · not sent', sw: 'Inasubiri · haijatumwa' }, detail: { en: 'Kept on this device. It will be sent when you reconnect.', sw: 'Imehifadhiwa kwenye kifaa hiki. Itatumwa ukirudi mtandaoni.' }, icon: Hourglass, tone: 'warn' },
  delivered: { label: { en: 'Delivered', sw: 'Imefika' }, detail: { en: 'The clinic inbox received it. Nobody has reviewed it yet.', sw: 'Imepokelewa kwenye kikasha cha kliniki. Bado haijapitiwa na mtu.' }, icon: Send, tone: 'teal' },
  failed: { label: { en: 'Failed · not sent', sw: 'Imeshindikana · haijatumwa' }, detail: { en: 'The clinic has not received this message.', sw: 'Kliniki haijapokea ujumbe huu.' }, icon: CircleAlert, tone: 'warn' },
  reviewed: { label: { en: 'Reviewed', sw: 'Imepitiwa' }, detail: { en: 'A clinician has reviewed this request.', sw: 'Mtaalamu amepitia ombi hili.' }, icon: CheckCheck, tone: 'done' },
}
export function DeliveryPill({ status, lang }: { status: DeliveryStatus; lang: Lang }) {
  const d = DELIVERY[status]
  return <Pill tone={d.tone} icon={d.icon}>{pick(lang, d.label)}</Pill>
}

export const PLAN_STATUS: Record<RecoveryStatus, { label: Bi; detail: Bi; icon: LucideIcon; tone: Tone }> = {
  none: { label: { en: 'No plan linked', sw: 'Hakuna mpango uliounganishwa' }, detail: { en: 'Your clinic has not assigned a plan to this account.', sw: 'Kliniki yako haijapanga mpango kwenye akaunti hii.' }, icon: CircleDashed, tone: 'neutral' },
  awaiting: { label: { en: 'Awaiting review', sw: 'Inasubiri mapitio' }, detail: { en: 'You asked for a review. Follow your current instructions unless your clinician says otherwise.', sw: 'Umeomba mapitio. Fuata maelekezo ya sasa isipokuwa mtaalamu wako akisema vinginevyo.' }, icon: Clock3, tone: 'warn' },
  ready: { label: { en: 'Ready', sw: 'Tayari' }, detail: { en: 'Your assigned plan is current.', sw: 'Mpango uliopangiwa ni wa sasa.' }, icon: CircleCheck, tone: 'teal' },
  paused: { label: { en: 'Paused', sw: 'Imesitishwa' }, detail: { en: 'Your plan is paused until your clinician reviews it.', sw: 'Mpango wako umesitishwa hadi mtaalamu wako aupitie.' }, icon: CirclePause, tone: 'neutral' },
  overdue: { label: { en: 'Review overdue', sw: 'Mapitio yamechelewa' }, detail: { en: 'The review date has passed. Contact your clinic during opening hours.', sw: 'Tarehe ya mapitio imepita. Wasiliana na kliniki yako saa za kazi.' }, icon: ClockAlert, tone: 'warn' },
}

const MONTHS: Record<Lang, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  sw: ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ago', 'Sep', 'Okt', 'Nov', 'Des'],
}
/** "2026-12-28" or an ISO timestamp → "28 Dec 2026" (with "06:20" when a time is present). */
export function fmtDate(iso: string, lang: Lang = 'en', withTime = false) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return iso
  const date = `${d} ${MONTHS[lang][m - 1]} ${y}`
  return withTime && iso.length > 15 ? `${date}, ${iso.slice(11, 16)}` : date
}
