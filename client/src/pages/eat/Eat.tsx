import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, MapPin, PackageOpen, Pencil, Plus, Search, SearchX, Wallet } from 'lucide-react'
import { purchaseTotal, totalVerified, useStore } from '../../store'
import { L, pick, tzs, useL, useT } from '../../lib/i18n'
import { RECIPES, type Recipe } from '../../data/demo'
import { PHOTOS } from '../../lib/photos'
import { Button, ButtonLink, Card, Chip, cn, Dialog, Field, FieldError, focusFirstInvalid, Input, Meta, Mono, Notice, PageBanner, Photo, RemovableChip, RowTitle, SectionTitle, Select, Tabs } from '../../ui'
import { SharedPhoto, useOpenPhoto } from '../../ui/motion'
import ShoppingList from './ShoppingList'

type Tab = 'meals' | 'kitchen' | 'list'
const PATH: Record<Tab, string> = { meals: '/eat', kitchen: '/eat/kitchen', list: '/eat/list' }
const STAPLES = ['Rice', 'Onion', 'Tomato', 'Eggs', 'Oil', 'Maize flour', 'Beans', 'Salt']
const SW: Record<string, string> = { Rice: 'Mchele', Onion: 'Kitunguu', Tomato: 'Nyanya', Eggs: 'Mayai', Oil: 'Mafuta', 'Maize flour': 'Unga wa mahindi', Beans: 'Maharage', Salt: 'Chumvi' }

/** E01 · Eat (Meals / My kitchen / Shopping list). */
export default function Eat({ tab = 'meals' }: { tab?: Tab | string }) {
  const openPhoto = useOpenPhoto()
  const t = useT(), l = useL(), nav = useNavigate()
  const lang = useStore((s) => s.lang)
  const food = useStore((s) => s.food)
  const setPantry = useStore((s) => s.setPantry)
  const [useHave, setUseHave] = useState(false)
  const [quick, setQuick] = useState(false)
  const [nearby, setNearby] = useState(false)
  const [editBudget, setEditBudget] = useState(false)
  const [entry, setEntry] = useState('')
  const [entryError, setEntryError] = useState('')
  const b = food.budget
  const name = (p: string) => (lang === 'sw' ? SW[p] ?? p : p)
  const meal = { Dinner: t('Dinner', 'Chakula cha jioni'), Lunch: t('Lunch', 'Chakula cha mchana'), Breakfast: t('Breakfast', 'Kifungua kinywa') }[b.meal] ?? b.meal

  const add = (e: FormEvent) => {
    e.preventDefault()
    const v = entry.trim()
    const twin = food.pantry.some((p) => p.toLowerCase() === v.toLowerCase() || name(p).toLowerCase() === v.toLowerCase())
    if (!v || twin) {
      setEntryError(!v ? t('Type an item first, for example Beans.', 'Andika kitu kwanza, kwa mfano Maharage.') : t(`${v} is already in your kitchen list.`, `${v} tayari ipo kwenye orodha ya jiko lako.`))
      focusFirstInvalid()
      return
    }
    setPantry([...food.pantry, v[0].toUpperCase() + v.slice(1)])
    setEntry(''); setEntryError('')
  }
  const has = (r: Recipe) => r.ingredients.filter((i) => i.atHome || food.pantry.some((p) => i.name.en.toLowerCase().includes(p.toLowerCase()))).length
  const recipes = RECIPES
    .filter((r) => (!quick || r.minutes <= 25) && (!nearby || r.ingredients.every((i) => i.atHome || i.price !== null)))
    .sort((a, c) => (useHave ? has(c) - has(a) : 0))

  const pantryEditor = (
    <div className="flex flex-col gap-step-3">
      <div className="flex flex-wrap items-center gap-step-2">
        {food.pantry.map((p) => <RemovableChip key={p} tone={p === 'Rice' ? 'teal' : undefined} removeLabel={`${t('Remove', 'Ondoa')} ${name(p)}`} onRemove={() => setPantry(food.pantry.filter((x) => x !== p))}>{name(p)}</RemovableChip>)}
        {food.pantry.length === 0 && <Meta>{t('Nothing listed yet.', 'Hakuna kilichoorodheshwa bado.')}</Meta>}
      </div>
      <form onSubmit={add} className="flex gap-step-2 max-w-md">
        <Input value={entry} aria-describedby={entryError ? 'pantry-note' : undefined} invalid={!!entryError} onChange={(e) => { setEntry(e.target.value); setEntryError('') }} placeholder={t('Add an item you have', 'Ongeza kitu ulichonacho')} aria-label={t('Add an item you have', 'Ongeza kitu ulichonacho')} />
        <Button type="submit" variant="secondary" icon={Plus}>{t('Add', 'Ongeza')}</Button>
      </form>
      {entryError && <FieldError id="pantry-note">{entryError}</FieldError>}
    </div>
  )

  return (
    <div className="flex flex-col gap-step-5 rail:gap-step-6">
      <div className="flex flex-col gap-step-3 rail:gap-step-4">
        <PageBanner src={PHOTOS.market} position="object-[50%_27%]">{t('What can I make tonight?', 'Naweza kupika nini leo usiku?')}</PageBanner>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-step-3">
          <Tabs label={t('Eat sections', 'Sehemu za lishe')} value={tab as Tab} onChange={(id) => nav(PATH[id])} tabs={[{ id: 'meals', label: t('Meals', 'Milo') }, { id: 'kitchen', label: t('My kitchen', 'Jiko langu') }, { id: 'list', label: l('shoppingList') }]} />
          <button type="button" onClick={() => setEditBudget(true)} aria-label={t('Edit budget', 'Badili bajeti')} className="pressable inline-flex items-center justify-between gap-step-2 min-h-[44px] px-step-3 md:px-step-4 rounded-control bg-surface border border-outline hover:bg-surface-container shrink-0">
            <span className="inline-flex items-center gap-step-2"><Wallet className="w-4 h-4 text-primary" strokeWidth={1.75} aria-hidden /><Mono as="span" className="!text-on-surface">{tzs(b.amount)} · {b.people} {b.people === 1 ? t('person', 'mtu') : t('people', 'watu')} · {meal}</Mono></span>
            <Pencil className="w-4 h-4 text-on-surface-variant" strokeWidth={1.75} aria-hidden />
          </button>
        </div>
      </div>

      {tab === 'meals' && (<>
        <Card aria-label={t('Pantry items', 'Vitu vya jikoni')} className="flex flex-col gap-step-4">
          <div className="flex flex-col rail:flex-row rail:items-end justify-between gap-step-4">
            <div className="flex flex-col gap-step-2 min-w-0">
              <span className="font-label text-label-meta font-semibold">{t('In your kitchen', 'Jikoni kwako')}</span>
              {pantryEditor}
            </div>
            <div className="grid grid-cols-2 rail:flex gap-step-2 rail:gap-step-3 shrink-0">
              <Button variant="secondary" icon={PackageOpen} aria-pressed={useHave} onClick={() => setUseHave(!useHave)} className={cn(useHave && '!bg-primary-container !border-primary !text-on-primary-container')}>{t('Use what I have', 'Tumia nilichonacho')}</Button>
              <Button icon={Search} onClick={() => document.getElementById('meal-results')?.scrollIntoView({ block: 'start' })}>{t('Find meals', 'Tafuta milo')}</Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-step-2 pt-step-3 border-t border-outline-variant">
            <Chip icon={Clock} selected={quick} onClick={() => setQuick(!quick)}>{t('Ready in 25 min', 'Tayari kwa dak 25')}</Chip>
            <Chip icon={MapPin} selected={nearby} onClick={() => setNearby(!nearby)}>{t('Prices available nearby', 'Bei zinajulikana karibu')}</Chip>
          </div>
        </Card>

        <section aria-labelledby="meal-results" className="flex flex-col gap-step-4 scroll-mt-[88px]" id="meal-results-wrap">
          <SectionTitle id="meal-results">{t('Ideas for tonight', 'Mawazo ya leo usiku')}</SectionTitle>
          {recipes.length === 0 && <Notice icon={SearchX}>{t('No meal matches every filter. Remove one to see more.', 'Hakuna mlo unaolingana na vichujio vyote. Ondoa kimoja uone zaidi.')}</Notice>}
          <ul className="flex flex-col gap-step-3 rail:gap-step-4">
            {recipes.map((r, i) => {
              const planned = r.id === food.recipeId
              const ings = planned ? food.ingredients : r.ingredients
              const verified = totalVerified(ings)
              const total = purchaseTotal(ings)
              return (
                <Card as="article" key={r.id} elevated={i === 0} className="flex flex-col md:flex-row md:items-center justify-between gap-step-3 md:gap-step-6">
                  <div className="flex items-center gap-step-3 md:gap-step-6 min-w-0">
                    <SharedPhoto name={`recipe-${r.id}`}><Photo src={r.image} alt={r.alt} sizes="180px" className="w-24 h-20 md:w-44 md:h-auto md:aspect-[4/3] rounded-media shrink-0" /></SharedPhoto>
                    <div className="min-w-0 flex flex-col gap-step-1 md:gap-step-2">
                      <RowTitle className="md:!text-headline-section text-balance">{pick(lang, r.title)}</RowTitle>
                      {/* No affordability claim when a price is missing. */}
                      <Mono>{r.minutes} {l('min')} · {pick(lang, r.method)} · {verified ? `${t('Estimated purchases', 'Makadirio ya manunuzi')} ${tzs(total)}` : t('Local prices not yet entered', 'Bei za eneo lako bado hazijawekwa')}</Mono>
                      <p className="hidden md:block font-body text-body-reading text-on-surface-variant">
                        {verified ? t(`Uses ${has(r)} item${has(r) === 1 ? '' : 's'} already at home. Illustrative prototype prices.`, `Inatumia vitu ${has(r)} ulivyonavyo nyumbani. Bei za mfano tu.`) : t('Add your local market prices to check the total cost.', 'Weka bei za soko lako ili kukagua gharama yote.')}
                      </p>
                    </div>
                  </div>
                  <ButtonLink {...openPhoto(`/eat/${r.id}`)} variant={i === 0 ? 'primary' : 'secondary'} className="shrink-0">{verified ? t('View recipe and cost', 'Angalia mapishi na gharama') : t('View recipe', 'Angalia mapishi')}</ButtonLink>
                </Card>
              )
            })}
          </ul>
        </section>
      </>)}

      {tab === 'kitchen' && (
        <Card className="flex flex-col gap-step-5">
          <div className="flex flex-col gap-step-2">
            <SectionTitle>{t('What you have at home', 'Ulichonacho nyumbani')}</SectionTitle>
            <Meta>{t('Items here are left off your shopping list and never count towards the cost.', 'Vitu hivi haviwekwi kwenye orodha ya manunuzi wala kuhesabiwa kwenye gharama.')}</Meta>
          </div>
          {pantryEditor}
          <div className="flex flex-col gap-step-2 pt-step-4 border-t border-outline-variant">
            <span className="font-label text-label-meta font-semibold">{t('Common staples', 'Vyakula vya kawaida')}</span>
            <div className="flex flex-wrap gap-step-2">
              {STAPLES.map((s) => { const on = food.pantry.includes(s); return <Chip key={s} selected={on} onClick={() => setPantry(on ? food.pantry.filter((x) => x !== s) : [...food.pantry, s])}>{name(s)}</Chip> })}
            </div>
          </div>
        </Card>
      )}

      {tab === 'list' && <ShoppingList />}

      <BudgetDialog open={editBudget} onClose={() => setEditBudget(false)} />
    </div>
  )
}

function BudgetDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT()
  const lang = useStore((s) => s.lang)
  const budget = useStore((s) => s.food.budget)
  const setBudget = useStore((s) => s.setBudget)
  const showToast = useStore((s) => s.showToast)
  const [amount, setAmount] = useState(String(budget.amount))
  const [people, setPeople] = useState(budget.people)
  const [meal, setMeal] = useState(budget.meal)
  const n = Number(amount)
  const valid = Number.isFinite(n) && n >= 500 && n <= 500000
  const save = () => { setBudget({ amount: n, people, meal }); showToast(t('Budget updated', 'Bajeti imesasishwa')); onClose() }
  return (
    <Dialog open={open} onClose={onClose} title={t('Edit budget', 'Badili bajeti')} footer={<><Button variant="secondary" onClick={onClose}>{pick(lang, L.cancel)}</Button><Button onClick={save} disabled={!valid}>{pick(lang, L.saveChanges)}</Button></>}>
      <Field label={t('Spending limit (TZS)', 'Kikomo cha matumizi (TZS)')} htmlFor="b-amount" error={!valid ? t('Enter an amount between 500 and 500,000.', 'Weka kiasi kati ya 500 na 500,000.') : undefined} hint={t('Your limit for this meal. It is not a claim about market prices.', 'Kikomo chako kwa mlo huu. Si dai kuhusu bei za sokoni.')}>
        <Input id="b-amount" mono inputMode="numeric" value={amount} invalid={!valid} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} />
      </Field>
      <Field label={t('People eating', 'Watu watakaokula')} htmlFor="b-people"><Select id="b-people" value={people} onChange={(e) => setPeople(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6].map((p) => <option key={p}>{p}</option>)}</Select></Field>
      <Field label={t('Meal', 'Mlo')} htmlFor="b-meal"><Select id="b-meal" value={meal} onChange={(e) => setMeal(e.target.value)}><option value="Breakfast">{t('Breakfast', 'Kifungua kinywa')}</option><option value="Lunch">{t('Lunch', 'Chakula cha mchana')}</option><option value="Dinner">{t('Dinner', 'Chakula cha jioni')}</option></Select></Field>
    </Dialog>
  )
}
