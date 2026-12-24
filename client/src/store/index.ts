/**
 * Single client store. Persists to localStorage so the app works offline, and
 * mirrors each write to the API when a server session exists (see client/src/lib/api.ts).
 * The server takes the account from the session cookie; nothing here names one.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Lang } from '../lib/i18n'
import type { GuideSpeed } from '../guide/catalog'
import { RECIPES, type Ingredient, type Place } from '../data/demo'
import { api, care as careApi, clinic as clinicApi, isApiError, prices as pricesApi, privacy as privacyApi, type ClinicAppointment, type ClinicMessage, type DataRequestEntry, type PriceReport, type SavedPriceReport, type SessionUser } from '../lib/api'

export type CheckIn = 'ready' | 'low' | 'pain' | 'unwell'
export type DayStatus = 'done' | 'planned' | 'rest' | 'skipped' | 'unrecorded' | 'today'
export type SessionStatus = 'upnext' | 'done' | 'partial' | 'rest' | 'paused'
export type RecoveryStatus = 'none' | 'awaiting' | 'ready' | 'paused' | 'overdue'
export type DeliveryStatus = 'queued' | 'delivered' | 'failed' | 'reviewed'
export type Account = 'asha' | 'neema'

export interface TodaySession {
  routineId: string
  start: string // 24h HH:MM, East Africa Time
  minutes: number
  place: Place
  status: SessionStatus
  minutesDone: number
  feedback: null | 'easier' | 'right' | 'hard' | 'pain'
  checkIn: null | CheckIn
  /** clinician-assigned sessions cannot change duration in A02 */
  assigned: boolean
}
export interface ShopItem {
  id: string
  name: string
  nameSw?: string
  qty: string
  group: Ingredient['group']
  estimate: number | null
  actual: number | null
  bought: boolean
  haveIt: boolean
}
export interface Activity {
  id: string
  title: string
  titleSw?: string
  date: string // YYYY-MM-DD
  slot: 'Morning' | 'Afternoon' | 'Evening'
  time: string
  kind: 'move' | 'meal' | 'checkin' | 'rest' | 'clinic'
  status: 'planned' | 'done' | 'skipped'
  locked?: boolean
  recurrence: 'Once' | 'Selected days' | 'Every week' | 'Every month'
}
export interface Reminder {
  id: string
  kind: 'workout' | 'meal' | 'clinic' | 'planning'
  label: string
  time: string
  days: string[]
  on: boolean
  snoozedUntil?: string
}
export interface ReviewRequest {
  id: string
  patient: Account
  activity: string
  changed: string
  noticed: string
  note: string
  createdAt: string
  status: DeliveryStatus
  owner: string | null
  decision?: string
  urgent?: boolean
}
export interface PlanExercise {
  id: string
  name: string
  minutes: number | null
  reps: string | null
  instructions: string
  stop: string
}
export interface RecoveryPlan {
  status: RecoveryStatus
  version: number
  updated: string
  nextReview: string
  exercises: PlanExercise[]
  restrictions: string
  history: { version: number; date: string; author: string; reason: string }[]
}
export interface ChatMessage {
  id: string
  from: 'user' | 'afya'
  text: string
  actions?: { label: string; to: string }[]
  source?: string
  kind?: 'answer' | 'clarify' | 'restricted' | 'urgent' | 'offline'
}

type Ing = Ingredient & { swappedFrom?: string }

/**
 * How a write that needs an answer ended. `device`: there is no server session
 * (or, where the action allows it, no server to reach) and the change is kept
 * on this device. `ok: false`: a signed-in write the server did not take.
 */
export type Saved =
  | { ok: true; on: 'server' | 'device' }
  | { ok: false; reason: 'unreachable' | 'refused'; code: string; message: string }

export interface State {
  lang: Lang
  /**
   * `guidance: 'video'` is the animated 3D guide (the name is the one the server stores); `'illustrated'` is photo and steps.
   * The sound and voice settings belong to this device and are not sent to the account. `musicVolume` runs 0 to 1.
   * `speakEnglish` is the person's own choice to hear English when the device has no Kiswahili voice.
   * The `guide…` settings are how the animated guide plays and is shown: its speed, whether it is shown as in a mirror,
   * and whether the "drag to turn" hint has done its job. They stay on this device too: the server keeps no such settings.
   */
  prefs: {
    reducedMotion: boolean; captions: boolean; lowData: boolean; guidance: 'video' | 'illustrated'
    music: boolean; musicVolume: number; speech: boolean; speechRate: 'slow' | 'normal'; speakEnglish: boolean; voiceExplained: boolean
    guideSpeed: GuideSpeed; guideMirror: boolean; guideHintSeen: boolean
  }
  auth: { signedIn: boolean; onboarded: boolean; onboardingStep: number; contact: string }
  /** The account signed in on the server, or null when the app is running on local data only. */
  sessionUser: SessionUser | null
  /** Which fictional member record is open. Switched only from the prototype demo entry. */
  account: Account
  role: 'member' | 'clinician'
  online: boolean
  /** A warning sign is active: ordinary recommendations, reminders and streak prompts stay hidden. */
  urgent: boolean
  today: TodaySession
  week: DayStatus[]
  progress: { note: string; streakWeeks: number; streakPaused: boolean }
  food: {
    budget: { amount: number; people: number; meal: string; period: 'Per meal' | 'Per day' | 'Per week' }
    pantry: string[]
    recipeId: string
    ingredients: Ing[]
    shopping: ShopItem[]
    receiptTotal: number | null
  }
  chat: ChatMessage[]
  recovery: RecoveryPlan
  reviews: ReviewRequest[]
  calendar: Activity[]
  reminders: Reminder[]
  notifications: 'default' | 'granted' | 'denied'
  /** Reminders are held between these 24h times. Mirrors the Reminders screen's own setting. */
  quietHours: { from: string; to: string }
  saved: string[]
  offlineIds: string[]
  onboarding: Record<string, unknown>
  consent: { research: boolean; reminders: boolean; clinicSharing: boolean }
  sharing: { recipient: string; fields: string[]; reviewDate: string; active: boolean }
  /** Copy, correction and deletion requests. From the server when signed in; `local` ones exist on this device only. */
  dataRequests: DataRequestEntry[]
  /** The member's own local price observations. Never verified by being recorded. */
  priceReports: SavedPriceReport[]
  /** What a clinic has sent this member (never drafts). Filled from the server. */
  care: { messages: ClinicMessage[]; appointments: ClinicAppointment[] }
  /** Clinic workspace lists for a clinician session. Filled from the server. */
  clinic: { patients: { id: string; displayName: string }[]; appointments: ClinicAppointment[]; messages: ClinicMessage[] }
  toast: null | { id: number; text: string; tone: ToastTone; undo?: () => void }
  /** Lists being read from the server right now, by name. */
  loading: Record<string, boolean>
  /** Changes a signed-in person made that the server has not taken yet. */
  unsaved: number
  savingUnsaved: boolean
}

export type ToastTone = 'success' | 'error' | 'info'

export interface Actions {
  setLang: (l: Lang) => void
  setPrefs: (p: Partial<State['prefs']>) => void
  setAuth: (p: Partial<State['auth']>) => void
  setAccount: (a: Account, role?: State['role']) => void
  setOnline: (v: boolean) => void
  setUrgent: (v: boolean) => void
  updateToday: (p: Partial<TodaySession>) => void
  completeSession: (minutesDone: number, partial?: boolean) => void
  setProgress: (p: Partial<State['progress']>) => void
  setBudget: (p: Partial<State['food']['budget']>) => void
  setPantry: (items: string[]) => void
  setIngredientPrice: (id: string, price: number | null) => void
  swapIngredient: (fromId: string, to: { id: string; name: Ingredient['name']; qty: string; price: number | null }) => void
  addMissingToShopping: () => void
  updateShopItem: (id: string, p: Partial<ShopItem>) => void
  addShopItem: (item: Omit<ShopItem, 'id'>) => void
  removeShopItem: (id: string) => void
  /** Puts a removed item back where it was. */
  restoreShopItem: (item: ShopItem, index: number) => void
  setReceiptTotal: (n: number | null) => void
  pushChat: (m: Omit<ChatMessage, 'id'>) => void
  clearChat: () => void
  setRecovery: (p: Partial<RecoveryPlan>) => void
  addReview: (r: Omit<ReviewRequest, 'id' | 'createdAt' | 'status' | 'owner'>) => string
  updateReview: (id: string, p: Partial<ReviewRequest>) => void
  approvePlan: (exercises: PlanExercise[], reason: string, nextReview: string) => void
  addActivity: (a: Omit<Activity, 'id'>) => void
  updateActivity: (id: string, p: Partial<Activity>) => void
  removeActivity: (id: string) => void
  addReminder: (r: Omit<Reminder, 'id'>) => void
  updateReminder: (id: string, p: Partial<Reminder>) => void
  removeReminder: (id: string) => void
  setNotifications: (v: State['notifications']) => void
  setQuietHours: (p: Partial<State['quietHours']>) => void
  toggleSaved: (id: string) => void
  toggleOffline: (id: string) => void
  setOnboarding: (p: Record<string, unknown>) => void
  setConsent: (p: Partial<State['consent']>) => void
  setSharing: (p: Partial<State['sharing']>) => void
  // ---- screens that ask the server and wait for its answer -------------------
  /** Reads the list from the server (after sending anything kept on this device). Resolves false when a signed-in read failed. */
  loadDataRequests: () => Promise<boolean>
  requestData: (kind: DataRequestEntry['kind'], detail?: string) => Promise<Saved>
  loadPriceReports: () => Promise<boolean>
  reportPrice: (p: PriceReport) => Promise<Saved>
  loadClinic: () => Promise<boolean>
  proposeAppointment: (a: { patientId: string; patient: string; date: string; time: string; format: ClinicAppointment['format'] }) => Promise<Saved>
  updateAppointment: (id: string, p: Partial<Pick<ClinicAppointment, 'date' | 'time' | 'format' | 'availability' | 'confirmation'>>) => Promise<Saved>
  /** A new message, saved as a draft or sent. A send that cannot reach the server is kept as failed, never as sent. */
  addClinicMessage: (m: { patientId: string; to: string; text: string }, state: 'draft' | 'sent') => Promise<Saved>
  editClinicMessage: (id: string, text: string) => Promise<Saved>
  /** Sends a draft or retries a failed message. */
  sendClinicMessage: (id: string) => Promise<Saved>
  deleteClinicMessage: (id: string) => Promise<Saved>
  loadCare: () => Promise<boolean>
  respondAppointment: (id: string, confirmation: 'confirmed' | 'declined') => Promise<Saved>
  /** 'success' for a finished action, 'error' when something did not happen, 'info' for anything else. */
  showToast: (text: string, tone?: ToastTone, undo?: () => void) => void
  /** Sends the changes counted in `unsaved` again, oldest first. */
  retryUnsaved: () => Promise<void>
  hideToast: () => void
  hydrate: (p: Partial<State>) => void
  /** Takes a /api/bootstrap answer: switches the device to that account's record. */
  applySession: (data: Record<string, unknown>) => void
  /** Forget the server session on this device. The app carries on from local data. */
  clearSession: () => void
  resetDemo: () => void
  /** Clears this device's record and forgets the session. Used after an account is erased, or to clear a device that has no account. */
  eraseDevice: () => void
}

const uid = () => Math.random().toString(36).slice(2, 10)

export const initialState = (): State => ({
  lang: 'en',
  prefs: { reducedMotion: false, captions: true, lowData: false, guidance: 'video', music: true, musicVolume: 0.35, speech: true, speechRate: 'normal', speakEnglish: false, voiceExplained: false, guideSpeed: 'normal', guideMirror: false, guideHintSeen: false },
  auth: { signedIn: true, onboarded: true, onboardingStep: 1, contact: '' },
  sessionUser: null,
  account: 'asha',
  role: 'member',
  online: true,
  urgent: false,
  today: { routineId: 'morning-mobility', start: '06:30', minutes: 15, place: 'Home', status: 'upnext', minutesDone: 0, feedback: null, checkIn: null, assigned: false },
  week: ['done', 'rest', 'done', 'today', 'planned', 'rest', 'planned'],
  progress: { note: '', streakWeeks: 3, streakPaused: false },
  food: {
    budget: { amount: 5000, people: 1, meal: 'Dinner', period: 'Per meal' },
    pantry: ['Rice', 'Onion', 'Tomato', 'Eggs'],
    recipeId: 'rice-beans-mchicha',
    ingredients: RECIPES[0].ingredients.map((i) => ({ ...i })),
    shopping: [],
    receiptTotal: null,
  },
  chat: [],
  recovery: {
    status: 'ready',
    version: 2,
    updated: '2026-12-21',
    nextReview: '2026-12-28',
    restrictions: 'Stop if pain increases. No added load until review.',
    exercises: [
      { id: 'ex1', name: 'Seated knee extension', minutes: null, reps: '2 × 10 each side', instructions: 'Sit tall. Straighten one knee slowly, hold two seconds, lower with control.', stop: 'Stop if you feel sharp pain or swelling.' },
      { id: 'ex2', name: 'Supported heel raise', minutes: null, reps: '2 × 8', instructions: 'Hold a chair. Rise onto your toes, pause, lower slowly.', stop: 'Stop if you feel unsteady.' },
      { id: 'ex3', name: 'Short walk', minutes: 10, reps: null, instructions: 'Walk at a comfortable pace on level ground.', stop: 'Stop and rest if pain increases.' },
    ],
    history: [
      { version: 1, date: '2026-12-14', author: 'Demo physiotherapist', reason: 'Initial plan after assessment' },
      { version: 2, date: '2026-12-21', author: 'Demo physiotherapist', reason: 'Added short walk' },
    ],
  },
  reviews: [],
  calendar: [
    { id: 'c1', title: 'Morning mobility', titleSw: 'Mazoezi mepesi ya asubuhi', date: '2026-12-21', slot: 'Morning', time: '06:30', kind: 'move', status: 'done', recurrence: 'Selected days' },
    { id: 'c2', title: 'Rest day', titleSw: 'Siku ya kupumzika', date: '2026-12-22', slot: 'Morning', time: '', kind: 'rest', status: 'planned', recurrence: 'Every week' },
    { id: 'c3', title: 'Morning mobility', titleSw: 'Mazoezi mepesi ya asubuhi', date: '2026-12-23', slot: 'Morning', time: '06:30', kind: 'move', status: 'done', recurrence: 'Selected days' },
    { id: 'c4', title: 'Morning mobility', titleSw: 'Mazoezi mepesi ya asubuhi', date: '2026-12-24', slot: 'Morning', time: '06:30', kind: 'move', status: 'planned', recurrence: 'Selected days' },
    { id: 'c5', title: "Plan tonight's meal", titleSw: 'Panga mlo wa leo usiku', date: '2026-12-24', slot: 'Afternoon', time: '12:30', kind: 'meal', status: 'planned', recurrence: 'Once' },
    { id: 'c6', title: 'Evening check-in', titleSw: 'Tathmini ya jioni', date: '2026-12-24', slot: 'Evening', time: '19:00', kind: 'checkin', status: 'planned', recurrence: 'Every week' },
    { id: 'c7', title: 'Evening stretch', titleSw: 'Kunyoosha mwili jioni', date: '2026-12-25', slot: 'Evening', time: '18:30', kind: 'move', status: 'planned', recurrence: 'Once' },
    { id: 'c8', title: 'Rest day', titleSw: 'Siku ya kupumzika', date: '2026-12-26', slot: 'Morning', time: '', kind: 'rest', status: 'planned', recurrence: 'Every week' },
    { id: 'c9', title: 'Weekend walk', titleSw: 'Matembezi ya wikendi', date: '2026-12-27', slot: 'Morning', time: '07:00', kind: 'move', status: 'planned', recurrence: 'Every week' },
  ],
  reminders: [
    { id: 'r1', kind: 'workout', label: 'Morning mobility', time: '06:20', days: ['Mon', 'Wed', 'Thu'], on: true },
    { id: 'r2', kind: 'meal', label: "Plan tonight's meal", time: '12:30', days: ['Thu'], on: true },
    { id: 'r3', kind: 'planning', label: 'Plan next week', time: '17:00', days: ['Sun'], on: false },
  ],
  notifications: 'default',
  quietHours: { from: '21:00', to: '06:00' },
  saved: ['morning-mobility', 'rice-beans-mchicha'],
  offlineIds: ['morning-mobility'],
  onboarding: {},
  consent: { research: false, reminders: false, clinicSharing: false },
  sharing: { recipient: 'Demo clinic', fields: ['Assigned plan progress', 'Check-in answers', 'Review requests'], reviewDate: '2026-12-28', active: true },
  dataRequests: [],
  priceReports: [],
  care: { messages: [], appointments: [] },
  // Fictional starting rows for the on-device clinic demo; a clinician session replaces them with the server's lists.
  clinic: {
    patients: [],
    appointments: [{ id: 'a1', patientId: 'neema', patient: 'Neema K.', date: '2026-12-28', time: '10:00', format: 'In person', availability: 'Demo physiotherapist free 10:00–10:30', confirmation: 'confirmed' }],
    messages: [{ id: 'm1', patientId: 'neema', to: 'Neema K.', text: 'Your review is booked for 28 Dec at 10:00. Reply here if the time no longer suits you.', urgent: false, state: 'failed', at: '2026-12-23T15:40:00+03:00' }],
  },
  toast: null,
  loading: {},
  unsaved: 0,
  savingUnsaved: false,
})

const STATE_KEYS = new Set(Object.keys(initialState()))

export const useStore = create<State & Actions>()(
  persist(
    (set, get) => {
      /**
       * Best-effort mirror to the API. Skipped when there is no server session
       * (local-only use); a 401 means the session ended, so mirroring stops.
       */
      // One request at a time, in the order the changes were made: two quick
      // whole-list writes must not overtake each other on the way to the server.
      let queue: Promise<unknown> = Promise.resolve()
      const sync = (fn: () => Promise<unknown>) => {
        if (!get().sessionUser) return
        // Once one write is waiting, later ones wait behind it, so an old value never lands on top of a new one.
        if (outbox.length) { outbox.push(fn); set({ unsaved: outbox.length }); return }
        queue = queue.then(async () => {
          if (!get().sessionUser) return
          if (outbox.length) { outbox.push(fn); set({ unsaved: outbox.length }); return }
          try { await fn() } catch (e) { if (keep(e)) { outbox.push(fn); set({ unsaved: outbox.length }) } }
        })
      }
      /** Writes the server did not answer. Kept in memory while the page is open. */
      const outbox: (() => Promise<unknown>)[] = []
      const dropUnsaved = () => { outbox.length = 0; set({ unsaved: 0 }) }
      const say = (en: string, sw: string) => get().showToast(get().lang === 'sw' ? sw : en, 'error')
      /** Sorts out a failed write. True when it is worth sending again. */
      const keep = (e: unknown): boolean => {
        if (isApiError(e) && e.unauthenticated) {
          dropUnsaved(); set({ sessionUser: null })
          say('Your session ended, so the last change is only on this device. Sign in again to save it.', 'Muda wako wa kuingia umekwisha, kwa hiyo badiliko la mwisho lipo kwenye kifaa hiki tu. Ingia tena ili kulihifadhi.')
          return false
        }
        if (isApiError(e) && !e.unreachable && e.status < 500 && e.status !== 429) {
          say('The server did not accept the last change. It is only on this device.', 'Seva haikukubali badiliko la mwisho. Lipo kwenye kifaa hiki tu.')
          return false
        }
        return true
      }
      const flush = async () => {
        if (get().savingUnsaved || !outbox.length) return
        set({ savingUnsaved: true })
        let stuck = false
        while (outbox.length && !stuck) {
          const fn = outbox[0]
          try { await fn(); outbox.shift() } catch (e) { if (keep(e)) stuck = true; else outbox.shift() }
          set({ unsaved: outbox.length })
        }
        set({ savingUnsaved: false })
        if (stuck) say('Still not saved: the server could not be reached. Check your connection and try again.', 'Bado haijahifadhiwa: seva haikupatikana. Kagua mtandao wako kisha ujaribu tena.')
        else if (get().sessionUser) get().showToast(get().lang === 'sw' ? 'Mabadiliko yote yamehifadhiwa' : 'All changes saved')
      }
      if (typeof window !== 'undefined') {
        window.addEventListener('online', () => void flush())
        window.addEventListener('beforeunload', (e) => { if (outbox.length) e.preventDefault() })
      }
      /**
       * Sends a review request and keeps the local status honest: it only stays
       * "delivered" if the server took it. Sending again is safe (same id).
       */
      const postReview = (r: ReviewRequest, status: DeliveryStatus) => {
        if (!get().sessionUser || get().role !== 'member') return
        const mark = (st: DeliveryStatus) => set((s) => ({ reviews: s.reviews.map((x) => (x.id === r.id && x.status !== 'reviewed' ? { ...x, status: st } : x)) }))
        void api.post('/reviews', { id: r.id, activity: r.activity, changed: r.changed, noticed: r.noticed, note: r.note, status, urgent: r.urgent ?? false })
          .catch((e: unknown) => {
            if (isApiError(e) && e.unauthenticated) set({ sessionUser: null })
            mark(isApiError(e) && !e.unreachable && !e.unauthenticated ? 'failed' : 'queued')
          })
      }
      /**
       * A write whose result the screen shows. Unlike `sync` it is awaited and
       * reports failure. Without a server session it resolves as kept on the device.
       */
      const attempt = async (fn: () => Promise<unknown>): Promise<Saved> => {
        if (!get().sessionUser) return { ok: true, on: 'device' }
        try { await fn(); return { ok: true, on: 'server' } } catch (e) {
          if (isApiError(e) && e.unauthenticated) set({ sessionUser: null })
          return { ok: false, reason: isApiError(e) && e.unreachable ? 'unreachable' : 'refused', code: isApiError(e) ? e.code : 'unknown', message: e instanceof Error ? e.message : '' }
        }
      }
      /** A signed-in read. False when it failed; with no session there is nothing to read and local data stands. */
      const reading = new Map<string, Promise<boolean>>()
      const read = (key: string, fn: () => Promise<void>): Promise<boolean> => {
        if (!get().sessionUser) return Promise.resolve(true)
        // One read of a list at a time: a second caller gets the answer of the one in flight.
        const running = reading.get(key)
        if (running) return running
        set((s) => ({ loading: { ...s.loading, [key]: true } }))
        const p = fn().then(() => true, (e: unknown) => {
          if (isApiError(e) && e.unauthenticated) { set({ sessionUser: null }); return true }
          return false
        }).finally(() => { reading.delete(key); set((s) => ({ loading: { ...s.loading, [key]: false } })) })
        reading.set(key, p)
        return p
      }
      const setClinic = (fn: (c: State['clinic']) => Partial<State['clinic']>) => set((s) => ({ clinic: { ...s.clinic, ...fn(s.clinic) } }))
      const patchMessage = (id: string, p: Partial<ClinicMessage>) => setClinic((c) => ({ messages: c.messages.map((m) => (m.id === id ? { ...m, ...p } : m)) }))
      const now = () => new Date().toISOString()
      const syncShopping = () => sync(() => api.put('/shopping', { items: get().food.shopping }))
      const syncMealPlan = () => sync(() => api.put('/meal-plan', { recipeId: get().food.recipeId, ingredients: get().food.ingredients, receiptTotal: get().food.receiptTotal }))
      // PUT creates or replaces, so a row made while offline still reaches the server later.
      const syncActivity = (id: string) => { const a = get().calendar.find((x) => x.id === id); if (a) sync(() => api.put(`/activities/${id}`, a)) }
      const syncReminder = (id: string) => { const r = get().reminders.find((x) => x.id === id); if (r) sync(() => api.put(`/reminders/${id}`, r)) }

      return {
      ...initialState(),
      setLang: (lang) => { set({ lang }); document.documentElement.lang = lang; sync(() => api.patch('/profile', { lang })) },
      setPrefs: (p) => {
        set((s) => ({ prefs: { ...s.prefs, ...p } }))
        // Sound and voice settings stay on this device: a phone and a shared computer rarely want the same ones.
        // So do the guide's settings: the server has nowhere to keep them, and would refuse a change that named nothing else.
        const { music: _m, musicVolume: _v, speech: _s, speechRate: _r, speakEnglish: _e, voiceExplained: _x, guideSpeed: _g, guideMirror: _i, guideHintSeen: _h, ...account } = p
        if (Object.keys(account).length) sync(() => api.patch('/preferences', account))
      },
      setAuth: (p) => {
        set((s) => ({ auth: { ...s.auth, ...p } }))
        if (p.onboarded !== undefined || p.onboardingStep !== undefined) sync(() => api.patch('/onboarding', { onboarded: p.onboarded, step: p.onboardingStep }))
        // Signing out ends the server session too, not just the local flag.
        if (p.signedIn === false && get().sessionUser) { dropUnsaved(); void api.post('/auth/logout').catch(() => {}); set({ sessionUser: null }) }
      },
      setAccount: (account, role = 'member') => set({ account, role }),
      setOnline: (online) => {
        set({ online })
        // A queued clinical message stays visibly unsent until we are back online.
        if (online) get().reviews.filter((r) => r.status === 'queued').forEach((r) => get().updateReview(r.id, { status: 'delivered' }))
      },
      setUrgent: (urgent) => set({ urgent }),
      updateToday: (p) => { set((s) => ({ today: { ...s.today, ...p } })); sync(() => api.patch('/today', get().today)) },
      completeSession: (minutesDone, partial = false) => {
        set((s) => ({
          today: { ...s.today, status: partial ? 'partial' : 'done', minutesDone },
          week: s.week.map((d, i) => (i === 3 && !partial ? 'done' : d)),
          calendar: s.calendar.map((a) => (a.id === 'c4' && !partial ? { ...a, status: 'done' } : a)),
        }))
        sync(() => api.post('/sessions', { routineId: get().today.routineId, minutesDone, partial }))
        sync(() => api.patch('/today', get().today))
        sync(() => api.patch('/progress', { week: get().week }))
        if (!partial) syncActivity('c4')
      },
      setProgress: (p) => { set((s) => ({ progress: { ...s.progress, ...p } })); if (Object.keys(p).length) sync(() => api.patch('/progress', p)) },
      setBudget: (p) => { set((s) => ({ food: { ...s.food, budget: { ...s.food.budget, ...p } } })); sync(() => api.patch('/budget', get().food.budget)) },
      setPantry: (pantry) => { set((s) => ({ food: { ...s.food, pantry } })); sync(() => api.put('/pantry', { items: pantry })) },
      setIngredientPrice: (id, price) => { set((s) => ({ food: { ...s.food, ingredients: s.food.ingredients.map((i) => (i.id === id ? { ...i, price } : i)) } })); syncMealPlan() },
      swapIngredient: (fromId, to) => {
        set((s) => ({
          food: {
            ...s.food,
            ingredients: s.food.ingredients.map((i) => (i.id === fromId ? { ...i, id: to.id, name: to.name, qty: to.qty, price: to.price, swappedFrom: fromId } : i)),
            shopping: s.food.shopping.map((it) => (it.id === fromId ? { ...it, id: to.id, name: to.name.en, nameSw: to.name.sw, qty: to.qty, estimate: to.price } : it)),
          },
        }))
        syncMealPlan(); syncShopping()
      },
      addMissingToShopping: () => {
        set((s) => {
          const have = new Set(s.food.shopping.map((i) => i.id))
          const add = s.food.ingredients
            .filter((i) => !i.atHome && !have.has(i.id)) // only what is missing; duplicates merge
            .map<ShopItem>((i) => ({ id: i.id, name: i.name.en, nameSw: i.name.sw, qty: i.qty, group: i.group, estimate: i.price, actual: null, bought: false, haveIt: false }))
          return { food: { ...s.food, shopping: [...s.food.shopping, ...add] } }
        })
        syncShopping()
      },
      updateShopItem: (id, p) => { set((s) => ({ food: { ...s.food, shopping: s.food.shopping.map((i) => (i.id === id ? { ...i, ...p } : i)) } })); syncShopping() },
      addShopItem: (item) => { set((s) => ({ food: { ...s.food, shopping: [...s.food.shopping, { ...item, id: uid() }] } })); syncShopping() },
      removeShopItem: (id) => { set((s) => ({ food: { ...s.food, shopping: s.food.shopping.filter((i) => i.id !== id) } })); syncShopping() },
      restoreShopItem: (item, index) => { set((s) => (s.food.shopping.some((i) => i.id === item.id) ? s : { food: { ...s.food, shopping: [...s.food.shopping.slice(0, index), item, ...s.food.shopping.slice(index)] } })); syncShopping() },
      setReceiptTotal: (receiptTotal) => { set((s) => ({ food: { ...s.food, receiptTotal } })); syncMealPlan() },
      pushChat: (m) => { const msg = { ...m, id: uid() }; set((s) => ({ chat: [...s.chat, msg] })); sync(() => api.post('/chat/messages', msg)) },
      clearChat: () => { set({ chat: [] }); sync(() => api.del('/chat')) },
      setRecovery: (p) => set((s) => ({ recovery: { ...s.recovery, ...p } })),
      addReview: (r) => {
        const id = uid()
        const status: DeliveryStatus = get().online ? 'delivered' : 'queued'
        const review: ReviewRequest = { ...r, id, createdAt: '2026-12-24T06:20:00+03:00', status, owner: null }
        // The recovery record is Neema's; a request from another member never touches it.
        set((s) => ({ reviews: [review, ...s.reviews], recovery: r.patient === 'neema' ? { ...s.recovery, status: 'awaiting' } : s.recovery }))
        // The server files it under the signed-in member, whatever `patient` says here.
        postReview(review, status)
        return id
      },
      updateReview: (id, p) => {
        const before = get().reviews.find((r) => r.id === id)
        set((s) => ({ reviews: s.reviews.map((r) => (r.id === id ? { ...r, ...p } : r)) }))
        if (!before) return
        if (get().role === 'clinician') {
          // Owner, decision and closing belong to the clinic, per patient.
          const body = { owner: p.owner ?? undefined, decision: p.decision || undefined, status: p.status === 'reviewed' ? 'reviewed' : undefined }
          if (!get().sessionUser || !(body.owner || body.decision || body.status)) return
          // The clinic's record is the server's. If it does not take the change, the screen goes back to what is stored.
          queue = queue.then(() => api.patch(`/clinic/patients/${encodeURIComponent(before.patient)}/reviews/${encodeURIComponent(id)}`, body)).catch((e: unknown) => {
            if (isApiError(e) && e.unauthenticated) { set({ sessionUser: null }); return }
            set((s) => ({ reviews: s.reviews.map((r) => (r.id === id ? before : r)) }))
            get().showToast(isApiError(e) && e.unreachable ? 'The server could not be reached. The request was not changed.' : 'The server did not save this change. The request is shown as stored.', 'error')
          })
        } else if (p.status && p.status !== 'reviewed') {
          postReview({ ...before, ...p }, p.status)
        }
      },
      approvePlan: (exercises, reason, nextReview) => {
        const base = get().recovery.version
        // A new version retires the previous one and refreshes the member's Recovery screen.
        set((s) => ({
          recovery: {
            ...s.recovery, status: 'ready', exercises, nextReview, version: s.recovery.version + 1, updated: '2026-12-24',
            history: [...s.recovery.history, { version: s.recovery.version + 1, date: '2026-12-24', author: 'Demo physiotherapist', reason }],
          },
          reviews: s.reviews.map((r) => (r.status !== 'reviewed' ? { ...r, status: 'reviewed', decision: reason } : r)),
        }))
        if (!get().sessionUser) return
        // The server numbers the version and records the author; its answer replaces the local guess.
        void api.put<RecoveryPlan>(`/clinic/patients/${get().account}/plan`, { exercises, restrictions: get().recovery.restrictions, nextReview: nextReview || null, reason, baseVersion: base })
          .then((plan) => set({ recovery: plan }))
          .catch((e: unknown) => {
            if (!isApiError(e) || e.unreachable) return
            if (e.unauthenticated) { set({ sessionUser: null }); return }
            // Refused (changed elsewhere, sharing stopped, ...): show what the server really holds.
            get().showToast(get().lang === 'sw' ? 'Mpango haukuhifadhiwa kwenye seva. Toleo la sasa limepakiwa upya.' : 'The plan was not saved on the server. The current version was reloaded.', 'error')
            void api.get<Record<string, unknown>>('/bootstrap').then((d) => get().applySession(d)).catch(() => {})
          })
      },
      addActivity: (a) => { const item = { ...a, id: uid() }; set((s) => ({ calendar: [...s.calendar, item] })); syncActivity(item.id) },
      updateActivity: (id, p) => {
        set((s) => ({ calendar: s.calendar.map((a) => (a.id === id ? { ...a, ...p } : a)) }))
        if (id === 'c4' && p.time) { set((s) => ({ today: { ...s.today, start: p.time! } })); sync(() => api.patch('/today', get().today)) } // Calendar edits reflect on Today
        syncActivity(id)
      },
      removeActivity: (id) => { set((s) => ({ calendar: s.calendar.filter((a) => a.id !== id) })); sync(() => api.del(`/activities/${id}`)) },
      addReminder: (r) => { const item = { ...r, id: uid() }; set((s) => ({ reminders: [...s.reminders, item] })); syncReminder(item.id) },
      updateReminder: (id, p) => { set((s) => ({ reminders: s.reminders.map((r) => (r.id === id ? { ...r, ...p } : r)) })); syncReminder(id) },
      removeReminder: (id) => { set((s) => ({ reminders: s.reminders.filter((r) => r.id !== id) })); sync(() => api.del(`/reminders/${id}`)) },
      setNotifications: (notifications) => { set({ notifications }); sync(() => api.patch('/preferences', { notifications })) },
      setQuietHours: (p) => {
        const next = { ...get().quietHours, ...p }
        set({ quietHours: next })
        if (/^\d\d:\d\d$/.test(next.from) && /^\d\d:\d\d$/.test(next.to)) sync(() => api.patch('/preferences', { quietFrom: next.from, quietTo: next.to }))
      },
      toggleSaved: (id) => { set((s) => ({ saved: s.saved.includes(id) ? s.saved.filter((x) => x !== id) : [...s.saved, id] })); sync(() => api.put('/saved', { ids: get().saved })) },
      toggleOffline: (id) => { set((s) => ({ offlineIds: s.offlineIds.includes(id) ? s.offlineIds.filter((x) => x !== id) : [...s.offlineIds, id] })); sync(() => api.put('/offline', { ids: get().offlineIds })) },
      setOnboarding: (p) => { set((s) => ({ onboarding: { ...s.onboarding, ...p } })); if (Object.keys(p).length) sync(() => api.patch('/onboarding', { answers: p })) },
      setConsent: (p) => { set((s) => ({ consent: { ...s.consent, ...p } })); if (Object.keys(p).length) sync(() => api.patch('/consents', p)) },
      setSharing: (p) => {
        set((s) => ({ sharing: { ...s.sharing, ...p } }))
        // Stopping sharing closes the clinic's access on the server at once.
        const sh = get().sharing
        if (get().role === 'member') sync(() => api.put('/sharing', { recipient: sh.recipient, fields: sh.fields, reviewDate: sh.reviewDate || null, active: sh.active }))
      },
      // ---- data rights -----------------------------------------------------
      loadDataRequests: () => read('requests', async () => {
        // Requests made while the server was out of reach are sent first, oldest first.
        for (const r of get().dataRequests.filter((x) => x.local).reverse()) {
          await privacyApi.request(r.kind, r.detail || undefined)
          set((s) => ({ dataRequests: s.dataRequests.filter((x) => x.id !== r.id) }))
        }
        const { requests } = await privacyApi.list()
        set((s) => ({ dataRequests: [...s.dataRequests.filter((x) => x.local), ...requests] }))
      }),
      requestData: async (kind, detail) => {
        let entry: DataRequestEntry = { id: `local-${uid()}`, kind, detail: detail ?? '', status: 'received', createdAt: now(), completedAt: null, local: true }
        const out = await attempt(async () => { const r = await privacyApi.request(kind, detail); entry = { ...entry, id: r.id, status: r.status, local: undefined } })
        // No server to take it: it is kept here and marked as not sent. A refusal is not kept.
        if (!out.ok && out.reason !== 'unreachable') return out
        set((s) => ({ dataRequests: [entry, ...s.dataRequests] }))
        return out.ok ? out : { ok: true, on: 'device' }
      },
      // ---- local prices ----------------------------------------------------
      loadPriceReports: () => read('prices', async () => {
        for (const r of get().priceReports.filter((x) => x.local).reverse()) {
          const { id: _id, status: _status, local: _local, ...body } = r
          await pricesApi.report(body)
          set((s) => ({ priceReports: s.priceReports.filter((x) => x.id !== r.id) }))
        }
        const { reports } = await pricesApi.list()
        set((s) => ({ priceReports: [...s.priceReports.filter((x) => x.local), ...reports] }))
      }),
      reportPrice: async (p) => {
        let entry: SavedPriceReport = { ...p, id: `local-${uid()}`, status: 'unverified', local: true }
        const out = await attempt(async () => { const r = await pricesApi.report(p); entry = { ...p, id: r.id, status: r.status } })
        if (!out.ok && out.reason !== 'unreachable') return out
        set((s) => ({ priceReports: [entry, ...s.priceReports] }))
        return out.ok ? out : { ok: true, on: 'device' }
      },
      // ---- clinic workspace -------------------------------------------------
      loadClinic: () => read('clinic', async () => {
        if (get().sessionUser?.role !== 'clinician') return
        const [a, m] = await Promise.all([clinicApi.appointments(), clinicApi.messages()])
        const stored = [...m.routine, ...m.urgent].sort((x, y) => (x.at < y.at ? 1 : -1))
        const ids = new Set(stored.map((x) => x.id))
        // Messages the server never received stay listed (as draft or failed) until they are sent or deleted.
        setClinic((c) => ({ appointments: a.appointments, messages: [...c.messages.filter((x) => x.local && !ids.has(x.id)), ...stored] }))
      }),
      proposeAppointment: async (a) => {
        const row: ClinicAppointment = { id: uid(), patientId: a.patientId, patient: a.patient, date: a.date, time: a.time, format: a.format, availability: 'Slot held, not confirmed', confirmation: 'proposed' }
        const out = await attempt(() => clinicApi.proposeAppointment({ id: row.id, patientId: row.patientId, date: row.date, time: row.time, format: row.format, availability: row.availability }))
        if (out.ok) setClinic((c) => ({ appointments: [...c.appointments, row].sort((x, y) => (x.date + x.time < y.date + y.time ? -1 : 1)) }))
        return out
      },
      updateAppointment: async (id, p) => {
        const out = await attempt(() => clinicApi.updateAppointment(id, p))
        if (out.ok) setClinic((c) => ({ appointments: c.appointments.map((x) => (x.id === id ? { ...x, ...p } : x)) }))
        return out
      },
      addClinicMessage: async (m, state) => {
        const row: ClinicMessage = { id: uid(), patientId: m.patientId, to: m.to, text: m.text, urgent: false, state, at: now() }
        const out = await attempt(() => clinicApi.saveMessage({ id: row.id, patientId: row.patientId, text: row.text, state }))
        if (out.ok) setClinic((c) => ({ messages: [row, ...c.messages] }))
        // The server was not reached: the text is kept here, as a draft or as a failed send. It is never shown as sent.
        else if (out.reason === 'unreachable') setClinic((c) => ({ messages: [{ ...row, state: state === 'sent' ? 'failed' : 'draft', local: true }, ...c.messages] }))
        return out
      },
      editClinicMessage: async (id, text) => {
        const cur = get().clinic.messages.find((m) => m.id === id)
        if (!cur || cur.state === 'sent') return { ok: false, reason: 'refused', code: 'already_sent', message: 'A sent message cannot be changed.' }
        const out: Saved = cur.local ? { ok: true, on: 'device' } : await attempt(() => clinicApi.editMessage(id, { text }))
        if (out.ok) patchMessage(id, { text })
        return out
      },
      sendClinicMessage: async (id) => {
        const cur = get().clinic.messages.find((m) => m.id === id)
        if (!cur) return { ok: false, reason: 'refused', code: 'not_found', message: 'This message no longer exists.' }
        // A message the server never stored is created there as sent; one it holds is sent or retried in place.
        const out = await attempt(async () => {
          if (!cur.local) return clinicApi.sendMessage(id)
          try { await clinicApi.saveMessage({ id, patientId: cur.patientId, text: cur.text, state: 'sent' }) } catch (e) {
            // An earlier attempt did arrive after all: send the stored copy.
            if (isApiError(e) && e.code === 'already_exists') return clinicApi.sendMessage(id)
            throw e
          }
        })
        if (out.ok) patchMessage(id, { state: 'sent', at: now(), local: undefined })
        // Not sent: a device-only message shows as failed; one the server holds keeps the state stored there.
        else if (cur.local) patchMessage(id, { state: 'failed', at: now() })
        return out
      },
      deleteClinicMessage: async (id) => {
        const cur = get().clinic.messages.find((m) => m.id === id)
        const out: Saved = !cur || cur.local ? { ok: true, on: 'device' } : await attempt(() => clinicApi.deleteMessage(id))
        if (out.ok) setClinic((c) => ({ messages: c.messages.filter((m) => m.id !== id) }))
        return out
      },
      // ---- member's side of clinic follow-up --------------------------------
      loadCare: () => read('care', async () => {
        if (get().sessionUser?.role !== 'member') return
        set({ care: await careApi.list() })
      }),
      respondAppointment: async (id, confirmation) => {
        const out = await attempt(() => careApi.respond(id, confirmation))
        if (out.ok) set((s) => ({ care: { ...s.care, appointments: s.care.appointments.map((a) => (a.id === id ? { ...a, confirmation } : a)) } }))
        return out
      },
      showToast: (text, tone = 'success', undo) => set({ toast: { id: Date.now(), text, tone, undo } }),
      retryUnsaved: () => flush(),
      hideToast: () => set({ toast: null }),
      // Server data wins field by field; anything the API does not return keeps its local value.
      hydrate: (p) => set((s) => {
        const next: Record<string, unknown> = {}
        for (const [k, v] of Object.entries(p)) {
          if (!STATE_KEYS.has(k) || k === 'toast' || k === 'online' || k === 'loading' || k === 'unsaved' || k === 'savingUnsaved') continue
          const cur = (s as unknown as Record<string, unknown>)[k]
          next[k] = v && cur && typeof v === 'object' && !Array.isArray(v) && typeof cur === 'object' ? { ...cur, ...v } : v
        }
        return next as Partial<State>
      }),
      applySession: (data) => {
        const u = data.user as SessionUser | undefined
        if (!u || typeof u.id !== 'string') return
        // A different account on this device starts from a clean local record, so
        // one person's data is never shown to, or uploaded for, the next.
        if (get().sessionUser?.id !== u.id) dropUnsaved()
        if (get().sessionUser?.id !== u.id) set({ ...initialState(), lang: get().lang, online: get().online })
        // What this device holds that the server never received survives the reload of the same account.
        const unsent = get().clinic.messages.filter((m) => m.local)
        const { user: _user, ...slices } = data
        get().hydrate(slices as Partial<State>)
        if (unsent.length && u.role === 'clinician') setClinic((c) => ({ messages: [...unsent.filter((m) => !c.messages.some((x) => x.id === m.id)), ...c.messages] }))
        set({ sessionUser: { id: u.id, role: u.role, displayName: u.displayName, demo: u.demo } })
        // Calendar and reminders are saved row by row. If the server holds none yet, send the
        // rows this device shows, so what is on screen and what is stored are the same list.
        if (u.role === 'member') {
          if (!Array.isArray(data.calendar)) get().calendar.forEach((a) => syncActivity(a.id))
          if (!Array.isArray(data.reminders)) get().reminders.forEach((r) => syncReminder(r.id))
        }
      },
      clearSession: () => { dropUnsaved(); set({ sessionUser: null }) },
      resetDemo: () => set({ ...initialState(), lang: get().lang, sessionUser: get().sessionUser }),
      eraseDevice: () => { dropUnsaved(); const s = initialState(); set({ ...s, lang: get().lang, online: get().online, auth: { ...s.auth, signedIn: false } }) },
      }
    },
    {
      name: 'afyaflow-v1',
      partialize: ({ toast: _t, loading: _l, unsaved: _u, savingUnsaved: _s, ...rest }) => rest,
      // A setting added after this device last saved (the guide's speed, mirror and hint) starts at its default instead of missing.
      merge: (persisted, current) => { const p = (persisted ?? {}) as Partial<State>; return { ...current, ...p, prefs: { ...current.prefs, ...p.prefs } } },
      version: 2,
      // v0 kept the clinic lists in the Reviews screen; give an on-device demo its starting rows.
      // v1 had no sound or voice settings; they start at their defaults.
      migrate: (persisted, version) => {
        const p = (persisted ?? {}) as Partial<State>
        if (version < 1 && !p.sessionUser && p.clinic && !p.clinic.appointments?.length && !p.clinic.messages?.length) p.clinic = { ...initialState().clinic, patients: p.clinic.patients ?? [] }
        if (version < 2) p.prefs = { ...initialState().prefs, ...p.prefs }
        return p as State & Actions
      },
    },
  ),
)

// ---- derived helpers -------------------------------------------------------
export const purchaseTotal = (ings: Ing[]) => ings.filter((i) => !i.atHome).reduce((n, i) => n + (i.price ?? 0), 0)
export const totalVerified = (ings: Ing[]) => ings.every((i) => i.atHome || i.price !== null)
export const sessionsDone = (week: DayStatus[]) => week.filter((d) => d === 'done').length
export const sessionsPlanned = 3
export const shoppingEstimate = (items: ShopItem[]) => items.filter((i) => !i.haveIt).reduce((n, i) => n + (i.actual ?? i.estimate ?? 0), 0)

/**
 * Asks the server who is signed in and loads that account's record.
 * Resolves to the session user, or null when nobody is signed in. Throws an
 * ApiError with `unreachable` when there is no API to ask (the app then stays on local data).
 */
export async function loadSession(): Promise<SessionUser | null> {
  try {
    const data = await api.get<Record<string, unknown>>('/bootstrap')
    useStore.getState().applySession(data)
    return useStore.getState().sessionUser
  } catch (e) {
    if (isApiError(e) && (e.unauthenticated || e.status === 403)) { useStore.getState().clearSession(); return null }
    throw e
  }
}
