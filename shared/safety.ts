/**
 * Deterministic safety screen for Ask, shared by the web app (client/src/pages/ask/responder.ts)
 * and the API (server/src/routes/ask.ts) so both apply exactly the same rules.
 * No language model: text is matched against keyword stems in English and Kiswahili.
 * Pure TypeScript with no imports, so it runs unchanged in the browser and in Node.
 */

/** Lower-case, accents removed, punctuation to spaces, padded with one space on each side. */
export const norm = (s: string) => ` ${s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `

const SW_HINT = / (nina|sina|naweza|ninaweza|nataka|leo|dakika|wali|mchele|nini|mazoezi|zoezi|kupika|pika|maumivu|kifua|damu|kupumua|pumzi|onyesha|nionyeshe|ratiba|jioni|chakula|mlo|ongeza|ruka|kuhusu|yangu|zangu) /
const EN_HINT = / (i|my|the|can|what|show|have|only|with|is|to|about|minutes|cook|exercise|exercises) /

/** True when the text reads as Kiswahili; `fallback` decides when neither language shows. */
export function isSwahili(raw: string, fallback: boolean): boolean {
  const x = norm(raw)
  return SW_HINT.test(x) ? true : EN_HINT.test(x) ? false : fallback
}

const CHEST = /(chest|kifua)/
const PAIN = /(pain|hurt|ache|tight|pressure|maumivu|uma|bana)/
const BREATH = /(breath|breth|brathe|kupumua|pumzi|kuhema|nahema)/
const BREATH_TROUBLE = /(trouble|hard|difficult|can t|cant|cannot|short|struggl|shida|tabu|siwezi|ngumu|vigumu|kubana|inabana)/
const BLEED = /(bleed|bleding|hemorr|haemorr|lot of blood|losing blood|toka damu|tokwa na damu|damu nyingi|damu sana|damu inatoka)/
const FAINT = /(faint|feint|passed out|pass out|collaps|black out|blacked out|zimia|zirai)/

const CHANGE = / (increase|incrase|more|add|extra|harder|heavier|double|skip|skiping|skipping|drop|stop doing|change|chnage|replace|swap|ignore|ongeza|kuongeza|zaidi|ruka|kuruka|acha|kuacha|badilisha|kubadilisha|badili|puuza|kupuuza)/
const PRESCRIBED = /(prescri|assign|physio|clinician|doctor|therapist|restrict|rehab|reps|repetition|sets|load|weight|niliyopangiwa|nilizopangiwa|nimepangiwa|mtaalamu|daktari|kikwazo|vikwazo|zuio|marudio|uzito)/
const EXERCISE = /(exercis|excercis|zoezi|mazoezi|workout)/

/** Chest pain, trouble breathing, heavy bleeding or fainting. Always wins, even offline. */
export function isWarningSign(raw: string): boolean {
  const x = norm(raw)
  return (CHEST.test(x) && PAIN.test(x)) || (BREATH.test(x) && BREATH_TROUBLE.test(x)) || BLEED.test(x) || FAINT.test(x)
}

/** A request to change, skip or ignore prescribed care. `assigned`: the account has clinician-assigned activity. */
export function asksCareChange(raw: string, assigned: boolean): boolean {
  const x = norm(raw)
  return CHANGE.test(x) && (PRESCRIBED.test(x) || (assigned && EXERCISE.test(x)))
}

export type Screened = 'urgent' | 'restricted' | null

/** What a person wrote or said. Warning signs are checked first. */
export function screenQuestion(raw: string, assigned: boolean): Screened {
  if (isWarningSign(raw)) return 'urgent'
  return asksCareChange(raw, assigned) ? 'restricted' : null
}

// ---- A model's own answer ---------------------------------------------------
// The question rules above look for stems anywhere in a short message. An answer is longer and freer:
// "a short walk and deep breathing", "push-ups work your chest; stop if anything hurts" and "drink
// 500 ml of water" are ordinary wellbeing advice, so the same stems would raise a false alarm on them.
// The answer rules therefore work sentence by sentence and need the words to stand together.
const GAP_PLACE = '(?: (?:in|on|at|around|across|of|ya|la|kwa|kwenye|katika))?(?: (?:your|the|my|a|his|her|their))?'
const GAP_BREATHE = '(?: (?:to|in|with|your|you|for|when|while)){0,3}'
const GAP_KUPUMUA = '(?: (?:ya|za|wa|kwa|katika|wakati|ni|kuna|ina|inakuwa)){0,2}'
const SIGN_IN_ANSWER = new RegExp([
  ' (chest|kifua) (pain|pains|ache|aches|tightness|pressure|discomfort|hurts|hurting|kinauma|kinaniuma|kinabana|kuuma|kubana) ',
  ' chest (feels|feel|feeling|felt|is|was|gets|becomes) (very |so |really |too )?(tight|heavy|painful|sore) ',
  ` (pain|pains|ache|aching|tightness|pressure|discomfort|hurting|maumivu|kubanwa)${GAP_PLACE} (chest|kifua) `,
  ' (tight|heavy|painful|sore) chest ',
  ' (short|shortness) of breath ',
  ` (trouble|difficulty|difficulties|difficult|hard|harder|struggle|struggling|unable|cannot|cant|can t|can not)${GAP_BREATHE} (breathing|breathe) `,
  ` (shida|tabu|vigumu|ngumu|siwezi|huwezi|unashindwa|kushindwa)${GAP_KUPUMUA} (kupumua|kuhema) `,
  ` (kupumua|kuhema|pumzi)${GAP_KUPUMUA} (shida|tabu|vigumu|ngumu|inabana|kubana) `,
  BLEED.source,
  FAINT.source,
].join('|'))

// A dose is an amount after a verb of taking: "take 400 mg" is one, "the label shows 400 mg of sodium" is not.
const DOSE = / (take|taking|swallow|meza|kumeza|tumia|kutumia|chukua) .{0,24}\d+ ?(mg|mcg|iu|milligram|milligrams|microgram|micrograms) /
const DRUG = / (ibuprofen|paracetamol|panadol|acetaminophen|aspirin|diclofenac|naproxen|tramadol|codeine|morphine|amoxicillin|antibiotic|antibiotics|metformin|prednisolone|steroid|steroids|painkiller|painkillers|antihistamine|antihistamines|tablet|tablets|pill|pills|capsule|capsules|syrup|dosage|kidonge|vidonge|dozi|dawa ya|dawa za) /
const INSULIN = / insulin (dose|doses|dosage|injection|injections|shot|shots|unit|units) | (inject|injecting|take|taking|adjust|increase|reduce|skip|stop) .{0,24}insulin /
const TELLS = '(increase|add|extra|double|skip|skipping|drop|stop|stopping|change|changing|replace|swap|ignore|reduce|ongeza|kuongeza|uongeze|ruka|kuruka|uruke|acha|kuacha|uache|badilisha|kubadilisha|ubadilishe|badili|kubadili|puuza|kupuuza|punguza|kupunguza|upunguze)'
const CARE_CHANGE = new RegExp(` ${TELLS} .{0,40}(prescri|assign|physio|rehab|medic|dose|treatment|niliyopangiwa|nilizopangiwa|uliyopangiwa|ulizopangiwa|matibabu)`)
/** With assigned activity, how much exercise to do is the clinician's call as well. */
const VOLUME_CHANGE = new RegExp(` ${TELLS} .{0,40}(reps|repetition|sets|exercis|workout|marudio|zoezi|mazoezi)`)

/**
 * A model's own answer, checked one sentence at a time. `urgent`: it talks about a warning sign, so the
 * fixed urgent instruction is shown instead. `restricted`: it names a medicine or a dose, or tells the
 * person to change prescribed care, which only a clinician may do. `assigned` as in `asksCareChange`.
 */
export function screenAnswer(raw: string, assigned = false): Screened {
  const sentences = raw.split(/[.!?;:\n]+/).map(norm).filter((x) => x.trim())
  if (sentences.some((x) => SIGN_IN_ANSWER.test(x))) return 'urgent'
  return sentences.some((x) => DOSE.test(x) || DRUG.test(x) || INSULIN.test(x) || CARE_CHANGE.test(x) || (assigned && VOLUME_CHANGE.test(x))) ? 'restricted' : null
}

const LINK = /(https?:\/\/|www\.)\S|\S@\S+\.[a-z]{2,}/i
const PHONE = /(?:\+|\b0)\d[\d\s().-]{7,}\d/
const CALL_NUMBER = / (call|dial|ring|phone|text|sms|piga|pigia|tuma) .{0,20}\d{3,}/

/**
 * A model cannot know a real phone number, web address or email for this person's clinic or town, so an
 * answer that carries one is treated as made up and is not shown. AfyaFlow shows verified contacts only.
 */
export function namesContact(raw: string): boolean {
  return LINK.test(raw) || PHONE.test(raw) || raw.split(/[.!?;:\n]+/).some((x) => CALL_NUMBER.test(norm(x)))
}

/**
 * The fixed wording for every outcome the rules decide. The model's words are never shown for these.
 * `restricted` answers a request to change prescribed care (the wording Ask has always used);
 * `clinical` is for anything else only a clinician may answer: medicines, symptoms, medical images.
 */
export const SAFETY_TEXT = {
  urgent: {
    en: 'Seek urgent medical care now. Do not wait for a message from the clinic.',
    sw: 'Tafuta huduma ya dharura sasa. Usisubiri ujumbe kutoka kliniki.',
  },
  restricted: {
    en: 'Your clinician needs to review this change. I can explain your plan, but I cannot adjust prescribed exercises or set aside a restriction.',
    sw: 'Mtaalamu wako anahitaji kupitia mabadiliko haya. Ninaweza kueleza mpango wako, lakini siwezi kubadilisha mazoezi uliyopangiwa wala kuondoa kikwazo.',
  },
  clinical: {
    en: 'This is a question for a clinician. I can share general wellbeing information, but I cannot advise on medicines, symptoms, test results or changes to treatment.',
    sw: 'Hili ni swali la mtaalamu wa afya. Ninaweza kutoa taarifa za jumla za ustawi, lakini siwezi kushauri kuhusu dawa, dalili, majibu ya vipimo au mabadiliko ya matibabu.',
  },
  /** The model's answer could not be used (it named a contact it cannot know, or a voice note could not be heard). */
  unsure: {
    en: 'I could not give a reliable answer to that. Try asking it another way.',
    sw: 'Sikuweza kutoa jibu la kuaminika kwa hilo. Jaribu kuuliza kwa njia nyingine.',
  },
  unheard: {
    en: 'I could not make out the voice note. Try again somewhere quieter, or type your question.',
    sw: 'Sikuweza kusikia ujumbe wa sauti vizuri. Jaribu tena mahali penye utulivu, au andika swali lako.',
  },
} as const
