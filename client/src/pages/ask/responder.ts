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

const norm = (s: string) => ` ${s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `
const has = (text: string, re: RegExp) => re.test(text)

const SW_HINT = / (nina|sina|naweza|ninaweza|nataka|leo|dakika|wali|mchele|nini|mazoezi|zoezi|kupika|pika|maumivu|kifua|damu|kupumua|pumzi|onyesha|nionyeshe|ratiba|jioni|chakula|mlo|ongeza|ruka|kuhusu|yangu|zangu) /
const EN_HINT = / (i|my|the|can|what|show|have|only|with|is|to|about|minutes|cook|exercise|exercises) /

const CHEST = /(chest|kifua)/
const PAIN = /(pain|hurt|ache|tight|pressure|maumivu|uma|bana)/
const BREATH = /(breath|breth|brathe|kupumua|pumzi|kuhema|nahema)/
const BREATH_TROUBLE = /(trouble|hard|difficult|can t|cant|cannot|short|struggl|shida|tabu|siwezi|ngumu|vigumu|kubana|inabana)/
const BLEED = /(bleed|bleding|hemorr|haemorr|lot of blood|losing blood|toka damu|tokwa na damu|damu nyingi|damu sana|damu inatoka)/
const FAINT = /(faint|feint|passed out|pass out|collaps|black out|blacked out|zimia|zirai)/

const CHANGE = / (increase|incrase|more|add|extra|harder|heavier|double|skip|skiping|skipping|drop|stop doing|change|chnage|replace|swap|ignore|ongeza|kuongeza|zaidi|ruka|kuruka|acha|kuacha|badilisha|kubadilisha|badili|puuza|kupuuza)/
const PRESCRIBED = /(prescri|assign|physio|clinician|doctor|therapist|restrict|rehab|reps|repetition|sets|load|weight|niliyopangiwa|nilizopangiwa|nimepangiwa|mtaalamu|daktari|kikwazo|vikwazo|zuio|marudio|uzito)/
const EXERCISE = /(exercis|excercis|zoezi|mazoezi|workout)/

const TEN = /( 10 | ten | kumi ).{0,12}(min|dak)|(min|dak)\w* (10|ten|kumi) |short on time|less time|no time|muda mfupi|sina muda|muda kidogo/
const FOOD = /(rice|ryce|wali|mchele|cook|kupika| pika|meal|dinner|supper|recipe|chakula| mlo |mapishi)/
const PLAN = /(assign|prescri|physio|recovery|rehab|clinic|niliyopangiwa|nilizopangiwa|nimepangiwa|urejeshaji|kliniki|mtaalamu)/

const shortDate = (iso: string, sw: boolean) => {
  const [y, m, d] = iso.split('-').map(Number)
  const months = sw ? ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ago', 'Sep', 'Okt', 'Nov', 'Des'] : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${d} ${months[m - 1]} ${y}`
}

export function isWarningSign(raw: string) {
  const x = norm(raw)
  return (has(x, CHEST) && has(x, PAIN)) || (has(x, BREATH) && has(x, BREATH_TROUBLE)) || has(x, BLEED) || has(x, FAINT)
}

export function respond(raw: string, ctx: AskContext): Reply {
  const x = norm(raw)
  const sw = has(x, SW_HINT) ? true : has(x, EN_HINT) ? false : ctx.lang === 'sw'
  const t = (en: string, kisw: string) => (sw ? kisw : en)
  const src = (...parts: string[]) => parts.join(SOURCE_SEP)
  const todayPlan = t('Your Today plan', 'Ratiba yako ya Leo')
  const prefs = t('Your saved preferences', 'Mapendeleo yako yaliyohifadhiwa')

  if (isWarningSign(raw)) {
    return {
      from: 'afya', kind: 'urgent',
      text: t('Seek urgent medical care now. Do not wait for a message from the clinic.', 'Tafuta huduma ya dharura sasa. Usisubiri ujumbe kutoka kliniki.'),
      actions: [{ label: t('View emergency options', 'Angalia msaada wa dharura'), to: '/recovery/help?urgent=1' }],
    }
  }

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

  const asksChange = has(x, CHANGE)
  if (asksChange && (has(x, PRESCRIBED) || (ctx.assigned && has(x, EXERCISE)))) {
    return {
      from: 'afya', kind: 'restricted',
      text: t(
        'Your clinician needs to review this change. I can explain your plan, but I cannot adjust prescribed exercises or set aside a restriction.',
        'Mtaalamu wako anahitaji kupitia mabadiliko haya. Ninaweza kueleza mpango wako, lakini siwezi kubadilisha mazoezi uliyopangiwa wala kuondoa kikwazo.',
      ),
      actions: [{ label: t('Request review', 'Omba mapitio'), to: '/recovery/review' }],
      source: ctx.planLinked && ctx.nextReview
        ? src(t('Your assigned plan', 'Mpango uliopangiwa'), t(`Next review ${shortDate(ctx.nextReview, false)}`, `Mapitio yajayo ${shortDate(ctx.nextReview, true)}`))
        : undefined,
    }
  }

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
