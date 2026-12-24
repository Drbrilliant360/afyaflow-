/**
 * Deterministic rules responder for Ask. There is no language model here: text is matched
 * against keyword stems (English and Kiswahili) and mapped to a fixed, reviewed reply.
 * It only explains approved options and links to the screen where a change is confirmed;
 * it never edits a plan. Warning signs always win, even offline.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Lang } from '../../lib/i18n'
import type { ChatMessage } from '../../store'
import { isSwahili, isWarningSign, norm, SAFETY_TEXT, screenQuestion } from '../../../../shared/safety'

export { isWarningSign }

export type Reply = Omit<ChatMessage, 'id'>
export interface AskContext {
  lang: Lang
  online: boolean
  /** The open record has clinician-assigned activity. */
  assigned: boolean
  planLinked: boolean
  exerciseCount: number
  /** ISO date, only when a review date really exists. */
  nextReview: string | null
}

/** Choices that send a follow-up question instead of navigating use this prefix in `to`. */
export const ASK_PREFIX = 'ask:'
export const SOURCE_SEP = ' · '
export const EXAMPLE_QUESTION = 'Leo nina dakika kumi tu kabla ya kazi. Naweza kubadilisha ratiba?'

const has = (text: string, re: RegExp) => re.test(text)

const EXERCISE = /(exercis|excercis|zoezi|mazoezi|workout)/
const TEN = /( 10 | ten | kumi ).{0,12}(min|dak)|(min|dak)\w* (10|ten|kumi) |short on time|less time|no time|muda mfupi|sina muda|muda kidogo/
const FOOD = /(rice|ryce|wali|mchele|cook|kupika| pika|meal|dinner|supper|recipe|chakula| mlo |mapishi)/
const PLAN = /(assign|prescri|physio|recovery|rehab|clinic|niliyopangiwa|nilizopangiwa|nimepangiwa|urejeshaji|kliniki|mtaalamu)/

const shortDate = (iso: string, sw: boolean) => {
  const [y, m, d] = iso.split('-').map(Number)
  const months = sw ? ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ago', 'Sep', 'Okt', 'Nov', 'Des'] : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${d} ${months[m - 1]} ${y}`
}

/**
 * The fixed reply for a warning sign or a request to change prescribed care. Used for the rules
 * here and for the same outcome coming back from the AI route, so both look and behave alike.
 */
export function safetyReply(kind: 'urgent' | 'restricted', sw: boolean, ctx: AskContext): Reply {
  const t = (en: string, kisw: string) => (sw ? kisw : en)
  if (kind === 'urgent') {
    return {
      from: 'afya', kind: 'urgent',
      text: t(SAFETY_TEXT.urgent.en, SAFETY_TEXT.urgent.sw),
      actions: [{ label: t('View emergency options', 'Angalia msaada wa dharura'), to: '/recovery/help?urgent=1' }],
    }
  }
  return {
    from: 'afya', kind: 'restricted',
    text: t(SAFETY_TEXT.restricted.en, SAFETY_TEXT.restricted.sw),
    actions: [{ label: t('Request review', 'Omba mapitio'), to: '/recovery/review' }],
    source: ctx.planLinked && ctx.nextReview
      ? [t('Your assigned plan', 'Mpango uliopangiwa'), t(`Next review ${shortDate(ctx.nextReview, false)}`, `Mapitio yajayo ${shortDate(ctx.nextReview, true)}`)].join(SOURCE_SEP)
      : undefined,
  }
}

export function respond(raw: string, ctx: AskContext): Reply {
  const x = norm(raw)
  const sw = isSwahili(raw, ctx.lang === 'sw')
  const t = (en: string, kisw: string) => (sw ? kisw : en)
  const src = (...parts: string[]) => parts.join(SOURCE_SEP)
  const todayPlan = t('Your Today plan', 'Ratiba yako ya Leo')
  const prefs = t('Your saved preferences', 'Mapendeleo yako yaliyohifadhiwa')

  const screened = screenQuestion(raw, ctx.assigned)
  if (screened === 'urgent') return safetyReply('urgent', sw, ctx)

  if (!ctx.online) {
    return {
      from: 'afya', kind: 'offline',
      text: t(
        'You are offline, so I cannot check your plan or preferences. I will not give personalised guidance until you reconnect. Guides you saved stay readable.',
        'Huna mtandao, kwa hiyo siwezi kuangalia ratiba au mapendeleo yako. Sitatoa ushauri unaokuhusu binafsi hadi urudi mtandaoni. Miongozo uliyohifadhi inaendelea kusomeka.',
      ),
      actions: [{ label: t('Open saved guides', 'Fungua miongozo iliyohifadhiwa'), to: '/saved' }],
    }
  }

  if (screened === 'restricted') return safetyReply('restricted', sw, ctx)

  if (has(x, TEN)) {
    if (ctx.assigned) {
      return {
        from: 'afya', kind: 'restricted',
        text: t('Your clinician needs to review this change. The duration of an assigned session is set by your clinician.', 'Mtaalamu wako anahitaji kupitia mabadiliko haya. Muda wa mazoezi uliyopangiwa umewekwa na mtaalamu wako.'),
        actions: [{ label: t('Request review', 'Omba mapitio'), to: '/recovery/review' }],
        source: t('Your assigned plan', 'Mpango uliopangiwa'),
      }
    }
    return {
      from: 'afya', kind: 'answer',
      text: t(
        'Yes. You can choose a ten-minute routine or postpone until this evening. Which would you prefer?',
        'Ndiyo. Unaweza kuchagua mazoezi ya dakika kumi au kuahirisha hadi jioni. Ungependa kufanya lipi?',
      ),
      actions: [
        { label: t('10 minutes', 'Dakika 10'), to: '/today/edit' },
        { label: t('Postpone until evening', 'Ahirisha hadi jioni'), to: '/today/edit' },
      ],
      source: src(todayPlan, prefs),
    }
  }

  if (has(x, FOOD)) {
    return {
      from: 'afya', kind: 'answer',
      text: t(
        'With rice at home, you could cook rice, beans and mchicha: about 30 minutes in one pot. Prices shown are illustrative, so check them before you shop.',
        'Ukiwa na mchele nyumbani, unaweza kupika wali, maharage na mchicha: takriban dakika 30 kwa sufuria moja. Bei zinazoonyeshwa ni za mfano, kwa hiyo zihakiki kabla ya kununua.',
      ),
      actions: [{ label: t('View recipe', 'Angalia mapishi'), to: '/eat/rice-beans-mchicha' }],
      source: src(t('Recipe catalogue (illustrative prices)', 'Orodha ya mapishi (bei za mfano)'), prefs),
    }
  }

  if (has(x, PLAN) || (has(x, EXERCISE) && has(x, / (my|show|yangu|zangu|onyesha|nionyeshe) /) && ctx.planLinked)) {
    if (!ctx.planLinked) {
      return {
        from: 'afya', kind: 'answer',
        text: t('No plan is linked to this account. Recovery explains how a clinic can connect an existing plan.', 'Hakuna mpango uliounganishwa na akaunti hii. Urejeshaji wa afya unaeleza jinsi kliniki inavyoweza kuunganisha mpango uliopo.'),
        actions: [{ label: t('Open Recovery', 'Fungua Urejeshaji wa afya'), to: '/recovery' }],
        source: t('Your Recovery page', 'Ukurasa wako wa Urejeshaji wa afya'),
      }
    }
    return {
      from: 'afya', kind: 'answer',
      text: t(
        `Your physiotherapist assigned ${ctx.exerciseCount} exercises. Recovery shows the instructions exactly as your clinician wrote them.`,
        `Mtaalamu wako wa fiziotherapia amekupangia mazoezi ${ctx.exerciseCount}. Urejeshaji wa afya unaonyesha maelekezo jinsi yalivyoandikwa na mtaalamu wako.`,
      ),
      actions: [{ label: t('View assigned exercises', 'Angalia mazoezi uliyopangiwa'), to: '/recovery' }],
      source: ctx.nextReview
        ? src(t('Your assigned plan', 'Mpango uliopangiwa'), t(`Next review ${shortDate(ctx.nextReview, false)}`, `Mapitio yajayo ${shortDate(ctx.nextReview, true)}`))
        : t('Your assigned plan', 'Mpango uliopangiwa'),
    }
  }

  return {
    from: 'afya', kind: 'clarify',
    text: t('I want to point you to the right place. Which of these is your question about?', 'Nataka kukuelekeza mahali sahihi. Swali lako linahusu lipi kati ya haya?'),
    actions: [
      { label: t('Today’s session', 'Mazoezi ya leo'), to: ASK_PREFIX + t('I only have ten minutes', 'Nina dakika kumi tu') },
      { label: t('A meal', 'Mlo'), to: ASK_PREFIX + t('What can I cook with rice?', 'Naweza kupika nini kwa wali?') },
      { label: t('My assigned plan', 'Mpango niliopangiwa'), to: ASK_PREFIX + t('Show my assigned exercises', 'Onyesha mazoezi niliyopangiwa') },
    ],
  }
}

/** Earlier conversations, kept on this device only. */
export interface Conversation { id: string; title: string; messages: ChatMessage[] }
export const useAskHistory = create<{ items: Conversation[]; archive: (messages: ChatMessage[]) => void; remove: (id: string) => void; reset: () => void }>()(
  persist(
    (set) => ({
      items: [],
      archive: (messages) => {
        const first = messages.find((m) => m.from === 'user')
        if (!first) return
        set((s) => ({ items: [{ id: first.id, title: first.text, messages }, ...s.items.filter((c) => c.id !== first.id)].slice(0, 8) }))
      },
      remove: (id) => set((s) => ({ items: s.items.filter((c) => c.id !== id) })),
      reset: () => set({ items: [] }),
    }),
    { name: 'afyaflow-ask-history' },
  ),
)
