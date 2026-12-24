import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Bookmark, BookmarkCheck, Clock, Flame, HardDrive, House, Info, MapPin, Minus, Plus, Replace, ShoppingBasket, TriangleAlert, Users, WheatOff, type LucideIcon } from 'lucide-react'
import { purchaseTotal, totalVerified, useStore } from '../../store'
import { pick, tzs, useL, useT } from '../../lib/i18n'
import { DEMO_NOW, recipeById, type Ingredient } from '../../data/demo'
import type { SavedPriceReport } from '../../lib/api'
import { fmtDate } from '../recovery/status'
import { Button, Card, Field, FieldError, focusFirstInvalid, IconButton, Input, Meta, Mono, Notice, PageTitle, Photo, Pill, RowTitle, Select, Tabs, TextLink } from '../../ui'
import { SkeletonRows } from '../../ui/feedback'
import { SharedPhoto } from '../../ui/motion'

type Tab = 'ingredients' | 'method'
type Row = Ingredient & { swappedFrom?: string }

export default function RecipeCost() {
  const t = useT(), l = useL(), nav = useNavigate()
  const { id } = useParams()
  const lang = useStore((s) => s.lang)
  const food = useStore((s) => s.food)
  const allergies = useStore((s) => s.onboarding.allergies)
  const saved = useStore((s) => s.saved.includes(id ?? '')), toggleSaved = useStore((s) => s.toggleSaved)
  const setBudget = useStore((s) => s.setBudget), setIngredientPrice = useStore((s) => s.setIngredientPrice)
  const addMissing = useStore((s) => s.addMissingToShopping), addShopItem = useStore((s) => s.addShopItem)
  const showToast = useStore((s) => s.showToast)
  const [tab, setTab] = useState<Tab>('ingredients')
  const [local, setLocal] = useState<Record<string, number>>({})
  const signedIn = useStore((s) => !!s.sessionUser)
  const priceReports = useStore((s) => s.priceReports)
  const loadPriceReports = useStore((s) => s.loadPriceReports)
  const [reportsFailed, setReportsFailed] = useState(false)
  // Signed in: the member's saved observations come from the server. Otherwise this device's own are shown.
  useEffect(() => { void loadPriceReports().then((ok) => setReportsFailed(!ok)) }, [signedIn, loadPriceReports])

  const recipe = recipeById(id)
  const planned = recipe.id === food.recipeId
  const people = food.budget.people
  const rows: Row[] = planned ? food.ingredients : recipe.ingredients.map((i) => ({ ...i, price: i.price ?? local[i.id] ?? null }))
  const verified = totalVerified(rows)
  const total = purchaseTotal(rows) * people
  const remaining = food.budget.amount - total
  const reports = priceReports.filter((r) => rows.some((i) => i.id === r.ingredientId))
  const latest = (ingId: string) => reports.find((r) => r.ingredientId === ingId && r.status !== 'rejected')
  const listed = Array.isArray(allergies) ? allergies.map(String).filter(Boolean) : []

  const setPrice = (ingId: string, value: string) => {
    const n = Number(value)
    if (!value || Number.isNaN(n) || n < 0) return
    if (planned) setIngredientPrice(ingId, n)
    else setLocal((p) => ({ ...p, [ingId]: n }))
  }
  const addToList = () => {
    if (planned) addMissing()
    else {
      const have = new Set(food.shopping.map((s) => s.name))
      rows.filter((i) => !i.atHome && !have.has(i.name.en)).forEach((i) => addShopItem({ name: i.name.en, nameSw: i.name.sw, qty: i.qty, group: i.group, estimate: i.price, actual: null, bought: false, haveIt: false }))
    }
    showToast(t('Missing items added to your shopping list', 'Viungo vinavyokosekana vimeongezwa kwenye orodha ya manunuzi'))
    nav('/eat/list')
  }

  return (
    <div className="flex flex-col gap-step-5 rail:gap-step-6">
      <TextLink to="/eat" icon={ArrowLeft} className="self-start">{l('eat')}</TextLink>

      <div className="grid grid-cols-1 rail:grid-cols-12 gap-step-5 rail:gap-step-8 items-start">
        <div className="rail:col-span-8 flex flex-col gap-step-5">
          <SharedPhoto name={`recipe-${recipe.id}`}><Photo src={recipe.image} alt={recipe.alt} className="w-full aspect-video rounded-media" /></SharedPhoto>
          <div className="flex items-start justify-between gap-step-3">
            <PageTitle>{pick(lang, recipe.title)}</PageTitle>
            <IconButton icon={saved ? BookmarkCheck : Bookmark} aria-pressed={saved} label={saved ? t('Remove bookmark', 'Ondoa alamisho') : t('Bookmark this meal', 'Alamisha mlo huu')} onClick={() => { toggleSaved(recipe.id); showToast(saved ? t('Removed from Saved', 'Imeondolewa kwenye Vilivyohifadhiwa') : t('Saved', 'Imehifadhiwa')) }} />
          </div>

          <dl className="grid grid-cols-2 md:grid-cols-4 gap-step-4 border-y border-outline-variant py-step-4">
            <div className="col-span-2 md:col-span-1 flex flex-col gap-step-1">
              <dt className="flex items-center gap-step-1 font-label text-label-meta text-on-surface-variant"><Users className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden />{t('Portions', 'Idadi ya walaji')}</dt>
              <dd className="flex items-center gap-step-2">
                <IconButton icon={Minus} label={t('Fewer people', 'Punguza watu')} disabled={people <= 1} className="disabled:opacity-45" onClick={() => setBudget({ people: people - 1 })} />
                <span aria-live="polite" className="font-mono tnum text-mono-data text-on-surface min-w-[72px] text-center">{people} {people === 1 ? t('person', 'mtu') : t('people', 'watu')}</span>
                <IconButton icon={Plus} label={t('More people', 'Ongeza watu')} disabled={people >= 6} className="disabled:opacity-45" onClick={() => setBudget({ people: people + 1 })} />
              </dd>
            </div>
            <Fact icon={Clock} label={t('Time', 'Muda')} value={`${recipe.minutes} ${l('min')}`} mono />
            <Fact icon={Flame} label={t('Cooking method', 'Njia ya kupika')} value={pick(lang, recipe.method)} />
            <div className="col-span-2 md:col-span-1"><Fact icon={WheatOff} label={t('Allergy status', 'Hali ya vizio')} value={pick(lang, recipe.allergens)} /></div>
          </dl>
          {listed.length > 0 && <Meta>{t('Restrictions you listed', 'Vikwazo ulivyoorodhesha')}: {listed.join(', ')}. {t('Compare them with the ingredients yourself; nothing is swapped automatically.', 'Vilinganishe na viungo wewe mwenyewe; hakuna kinachobadilishwa kiotomatiki.')}</Meta>}

          <Tabs label={t('Recipe sections', 'Sehemu za mapishi')} value={tab} onChange={setTab} tabs={[{ id: 'ingredients', label: t('Ingredients', 'Viungo') }, { id: 'method', label: t('Method', 'Jinsi ya kupika') }]} />

          {tab === 'ingredients' ? (
            <div role="tabpanel" className="flex flex-col gap-step-3">
              <ul className="divide-y divide-outline-variant border-b border-outline-variant">
                {rows.map((i) => (
                  <li key={i.id} className="py-step-3 flex flex-col gap-step-2">
                    <div className="flex items-baseline justify-between gap-step-3">
                      <div className="min-w-0">
                        <RowTitle as="p">{pick(lang, i.name)}</RowTitle>
                        <Meta>{i.qty}{people > 1 ? ` × ${people}` : ''}{i.swappedFrom ? ` · ${t('Replaces', 'Badala ya')} ${i.swappedFrom}` : ''}</Meta>
                      </div>
                      {i.atHome ? <Meta className="shrink-0 inline-flex items-center gap-step-1"><House className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden />{t('Already at home', 'Kipo nyumbani')}</Meta>
                        : i.price !== null ? <Mono className="shrink-0 !text-on-surface">{tzs(i.price * people)}</Mono>
                        : <Meta className="shrink-0">{t('Price unknown', 'Bei haijulikani')}</Meta>}
                    </div>
                    {latest(i.id) && <LocalPriceLine r={latest(i.id)!} />}
                    {!i.atHome && i.price === null && <PriceEntry id={i.id} onSave={(v) => setPrice(i.id, v)} />}
                    {!i.atHome && planned && <TextLink to={`/eat/${recipe.id}/swap/${i.id}`} icon={Replace} className="self-start">{t('Change ingredient', 'Badilisha kiungo')}</TextLink>}
                  </li>
                ))}
              </ul>
              <Notice icon={Info}>{t('Illustrative prototype prices. They are examples, not verified market prices.', 'Bei za mfano wa majaribio. Ni mifano tu, si bei za soko zilizothibitishwa.')}</Notice>
              <LocalPriceForm rows={rows} reports={reports} loadFailed={reportsFailed} />
            </div>
          ) : (
            <ol role="tabpanel" className="flex flex-col divide-y divide-outline-variant">
              {recipe.steps.map((s, n) => (
                <li key={n} className="flex gap-step-4 py-step-3">
                  <Mono as="span" className="shrink-0 w-6 !text-on-surface">{n + 1}</Mono>
                  <p className="font-body text-body-reading text-on-surface">{pick(lang, s)}</p>
                </li>
              ))}
            </ol>
          )}
        </div>

        <Card as="aside" aria-label={t('Cost summary', 'Muhtasari wa gharama')} className="rail:col-span-4 rail:sticky rail:top-[96px] flex flex-col gap-step-4">
          <RowTitle as="h2">{t('Budget', 'Bajeti')}</RowTitle>
          <dl aria-live="polite" className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant">
            <Line label={t('Meal limit', 'Kikomo cha mlo')} value={tzs(food.budget.amount)} />
            {verified ? <>
              <Line label={t('Estimated purchases', 'Makadirio ya manunuzi')} value={tzs(total)} />
              <Line label={remaining >= 0 ? t('Remaining', 'Inayobaki') : t('Over budget by', 'Imezidi bajeti kwa')} value={tzs(Math.abs(remaining))} danger={remaining < 0} strong />
            </> : <Line label={t('Estimated purchases', 'Makadirio ya manunuzi')} value={t('Total unverified', 'Jumla haijathibitishwa')} strong />}
          </dl>
          {!verified && <Meta>{t('Enter local price for the items marked unknown to see a total.', 'Weka bei ya eneo lako kwa viungo visivyo na bei ili kuona jumla.')}</Meta>}
          {verified && remaining < 0 && <p className="flex items-start gap-step-2 font-label text-label-meta text-danger"><TriangleAlert className="w-4 h-4 shrink-0 mt-[2px]" strokeWidth={1.75} aria-hidden />{t('This meal costs more than your limit. Change an ingredient or adjust portions.', 'Mlo huu unagharimu zaidi ya kikomo chako. Badilisha kiungo au punguza idadi ya walaji.')}</p>}
          <Meta>{t('Illustrative prototype prices', 'Bei za mfano wa majaribio')} · {people} {people === 1 ? t('person', 'mtu') : t('people', 'watu')}</Meta>
          <Button full icon={ShoppingBasket} onClick={addToList}>{t('Add to shopping list', 'Ongeza kwenye orodha ya manunuzi')}</Button>
          <Meta>{t('Only the items you do not have at home are added.', 'Ni viungo usivyo navyo nyumbani pekee vinavyoongezwa.')}</Meta>
        </Card>
      </div>
    </div>
  )
}

function Fact({ icon: I, label, value, mono }: { icon: LucideIcon; label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex flex-col gap-step-1 min-w-0">
      <dt className="flex items-center gap-step-1 font-label text-label-meta text-on-surface-variant"><I className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden />{label}</dt>
      <dd className={mono ? 'font-mono tnum text-mono-data text-on-surface' : 'font-label text-label-meta text-on-surface'}>{value}</dd>
    </div>
  )
}
function Line({ label, value, strong, danger }: { label: string; value: string; strong?: boolean; danger?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-step-3 py-step-3">
      <dt className={danger ? 'font-label text-label-meta text-danger' : 'font-label text-label-meta text-on-surface-variant'}>{label}</dt>
      <dd className={`font-mono tnum text-mono-data text-right ${danger ? 'text-danger' : 'text-on-surface'} ${strong ? 'font-semibold' : ''}`}>{value}</dd>
    </div>
  )
}

function PriceEntry({ id, onSave }: { id: string; onSave: (v: string) => void }) {
  const t = useT()
  const showToast = useStore((s) => s.showToast)
  const [v, setV] = useState('')
  const [bad, setBad] = useState(false)
  return (
    <form noValidate className="flex items-start gap-step-2" onSubmit={(e) => {
      e.preventDefault()
      if (v.trim() === '' || !(Number(v) >= 0)) { setBad(true); focusFirstInvalid(e.currentTarget); return }
      onSave(v); showToast(t('Price added to this recipe', 'Bei imeongezwa kwenye mapishi haya'))
    }}>
      <div className="flex-1 max-w-[240px]">
        <Field label={t('Enter local price', 'Weka bei ya eneo lako')} htmlFor={`price-${id}`} hint="TZS" error={bad ? t('Enter the price in shillings.', 'Weka bei kwa shilingi.') : undefined}>
          <Input id={`price-${id}`} mono type="number" inputMode="numeric" min={0} value={v} onChange={(e) => { setV(e.target.value); setBad(false) }} />
        </Field>
      </div>
      <Button type="submit" variant="secondary" className="mt-[28px]">{t('Use price', 'Tumia bei')}</Button>
    </form>
  )
}

/** A member's own observation beside the ingredient. It says where it is stored and never claims to be verified. */
function LocalPriceLine({ r }: { r: SavedPriceReport }) {
  const t = useT()
  const lang = useStore((s) => s.lang)
  return (
    <Meta className="inline-flex flex-wrap items-center gap-x-step-2 gap-y-step-1">
      <MapPin className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden />
      <span>{t('Your local price', 'Bei yako ya eneo')}: <span className="font-mono tnum text-on-surface">{tzs(r.price)}</span> · {r.quantity} · {r.area} · {fmtDate(r.observedOn, lang)}</span>
      <span>· {r.local ? t('kept on this device, not verified', 'imehifadhiwa kwenye kifaa hiki, haijathibitishwa') : r.status === 'verified' ? t('verified by a reviewer', 'imethibitishwa na mpitiaji') : t('recorded locally, not verified', 'imerekodiwa kieneo, haijathibitishwa')}</span>
    </Meta>
  )
}

const EMPTY = { ingredient: '', area: '', date: '', qty: '', price: '', source: '' }

/** Every detail is required before saving; a saved observation is labelled as locally recorded, never as verified. */
function LocalPriceForm({ rows, reports, loadFailed }: { rows: Row[]; reports: SavedPriceReport[]; loadFailed: boolean }) {
  const t = useT()
  const lang = useStore((s) => s.lang)
  const showToast = useStore((s) => s.showToast)
  const reportPrice = useStore((s) => s.reportPrice)
  const [f, setF] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [wrong, setWrong] = useState<Partial<Record<keyof typeof EMPTY, string>>>({})
  const loading = useStore((s) => !!s.loading.prices)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setWrong({ ...wrong, [k]: undefined }) }
  const name = (id?: string) => { const i = rows.find((x) => x.id === id); return i ? pick(lang, i.name) : t('Ingredient', 'Kiungo') }
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const price = Number(f.price)
    const need = (v: string, msg: string) => (v.trim() ? undefined : msg)
    const problems: typeof wrong = {
      ingredient: rows.some((i) => i.id === f.ingredient) ? undefined : t('Choose the ingredient.', 'Chagua kiungo.'),
      area: need(f.area, t('Enter the area or market.', 'Weka eneo au soko.')),
      date: !/^\d{4}-\d{2}-\d{2}$/.test(f.date) ? t('Enter the date you saw the price.', 'Weka tarehe uliyoiona bei.') : f.date > DEMO_NOW.date ? t('The date cannot be in the future.', 'Tarehe haiwezi kuwa ya baadaye.') : undefined,
      qty: need(f.qty, t('Enter the quantity, for example 1 bunch.', 'Weka kiasi, kwa mfano fungu 1.')),
      price: f.price.trim() === '' || !Number.isInteger(price) || price < 0 || price > 100_000_000 ? t('Enter the price in whole shillings.', 'Weka bei kwa shilingi kamili.') : undefined,
      source: need(f.source, t('Say where you saw the price.', 'Taja ulikoiona bei.')),
    }
    setWrong(problems); setError('')
    if (Object.values(problems).some(Boolean)) { focusFirstInvalid(e.currentTarget); return }
    setBusy(true)
    const out = await reportPrice({ ingredientId: f.ingredient, area: f.area.trim(), observedOn: f.date, quantity: f.qty.trim(), price, source: f.source.trim() })
    setBusy(false)
    if (!out.ok) { setError(`${t('The price was not saved.', 'Bei haikuhifadhiwa.')} ${out.message}`.trim()); return }
    showToast(out.on === 'server'
      ? t('Local price saved. It stays unverified until it is reviewed.', 'Bei ya eneo imehifadhiwa. Inabaki bila kuthibitishwa hadi ipitiwe.')
      : t('Local price kept on this device. It is unverified and has not been sent.', 'Bei ya eneo imehifadhiwa kwenye kifaa hiki. Haijathibitishwa na haijatumwa.'))
    setF(EMPTY)
  }
  return (
    <>
    <details className="rounded-panel border border-outline-variant bg-surface px-step-4">
      <summary className="min-h-[56px] flex items-center cursor-pointer font-label text-label-control rounded-control">{t('Record a local price', 'Andika bei ya eneo lako')}</summary>
      <form onSubmit={(e) => void submit(e)} noValidate className="pb-step-4 grid grid-cols-1 md:grid-cols-2 gap-step-4">
        <p className="md:col-span-2 font-label text-label-meta text-on-surface-variant">{t('Every detail is needed before a price can be considered for a verified label. Saving it does not verify it.', 'Kila taarifa inahitajika kabla bei haijafikiriwa kupewa alama ya kuthibitishwa. Kuihifadhi hakuithibitishi.')}</p>
        <Field label={t('Ingredient', 'Kiungo')} htmlFor="lp-ingredient" error={wrong.ingredient}><Select id="lp-ingredient" required value={f.ingredient} onChange={set('ingredient')}><option value="">{t('Choose…', 'Chagua…')}</option>{rows.map((i) => <option key={i.id} value={i.id}>{pick(lang, i.name)}</option>)}</Select></Field>
        <Field label={t('Area', 'Eneo')} htmlFor="lp-area" error={wrong.area}><Input id="lp-area" required maxLength={120} value={f.area} onChange={set('area')} placeholder={t('e.g. your ward or market', 'mf. kata au soko lako')} /></Field>
        <Field label={t('Observed date', 'Tarehe uliyoiona')} htmlFor="lp-date" error={wrong.date}><Input id="lp-date" type="date" mono required max={DEMO_NOW.date} value={f.date} onChange={set('date')} /></Field>
        <Field label={t('Quantity', 'Kiasi')} htmlFor="lp-qty" error={wrong.qty}><Input id="lp-qty" required maxLength={60} value={f.qty} onChange={set('qty')} placeholder={t('e.g. 1 bunch', 'mf. fungu 1')} /></Field>
        <Field label={t('Price', 'Bei')} htmlFor="lp-price" error={wrong.price} hint="TZS"><Input id="lp-price" mono type="number" inputMode="numeric" min={0} step={1} required value={f.price} onChange={set('price')} /></Field>
        <Field label={t('Price source', 'Chanzo cha bei')} htmlFor="lp-source" error={wrong.source}><Input id="lp-source" required maxLength={120} value={f.source} onChange={set('source')} placeholder={t('e.g. market stall, shop, receipt', 'mf. genge, duka, risiti')} /></Field>
        {error && <div className="md:col-span-2"><FieldError>{error}</FieldError></div>}
        <div className="md:col-span-2"><Button type="submit" variant="secondary" busy={busy}>{busy ? t('Saving…', 'Inahifadhi…') : t('Save observation', 'Hifadhi taarifa')}</Button></div>
      </form>
    </details>
      {loadFailed && <Notice tone="warn" icon={Info} role="status">{t('Your saved prices could not be loaded from the server. Only prices kept on this device are shown.', 'Bei ulizohifadhi hazikuweza kupakiwa kutoka kwenye seva. Zinaonyeshwa bei zilizopo kwenye kifaa hiki tu.')}</Notice>}
      {loading && reports.length === 0 && <SkeletonRows rows={2} label={t('Loading your saved prices', 'Inapakia bei ulizohifadhi')} />}
      {reports.length > 0 && (
        <section aria-labelledby="lp-saved" className="flex flex-col gap-step-2">
          <RowTitle as="h3"><span id="lp-saved">{t('Your recorded prices', 'Bei ulizorekodi')}</span></RowTitle>
          <ul className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant" aria-live="polite">
            {reports.map((r) => (
              <li key={r.id} className="py-step-3 flex flex-col gap-step-1">
                <div className="flex flex-wrap items-center justify-between gap-step-2">
                  <span className="font-label text-label-control text-on-surface">{name(r.ingredientId)} · <span className="font-mono tnum">{tzs(r.price)}</span> · {r.quantity}</span>
                  {r.local ? <Pill tone="warn" icon={HardDrive}>{t('Kept on this device · not sent', 'Kwenye kifaa hiki · haijatumwa')}</Pill>
                    : r.status === 'verified' ? <Pill tone="teal">{t('Verified by a reviewer', 'Imethibitishwa na mpitiaji')}</Pill>
                    : r.status === 'rejected' ? <Pill>{t('Not accepted by a reviewer', 'Haikukubaliwa na mpitiaji')}</Pill>
                    : <Pill icon={MapPin}>{t('Recorded locally · unverified', 'Imerekodiwa kieneo · haijathibitishwa')}</Pill>}
                </div>
                <Meta>{r.area} · {fmtDate(r.observedOn, lang)} · {r.source}</Meta>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
