import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Ban, Check, Info, Replace, SearchX } from 'lucide-react'
import { purchaseTotal, useStore } from '../../store'
import { pick, tzs, useT } from '../../lib/i18n'
import { recipeById, SWAPS } from '../../data/demo'
import { Button, ButtonLink, Card, cn, EmptyState, Field, Input, Meta, Mono, Notice, PageTitle, RowTitle, SectionTitle, TextLink } from '../../ui'

export default function Swap() {
  const t = useT(), nav = useNavigate()
  const { id, ingredient } = useParams()
  const lang = useStore((s) => s.lang)
  const food = useStore((s) => s.food)
  const allergies = useStore((s) => s.onboarding.allergies)
  const swapIngredient = useStore((s) => s.swapIngredient), showToast = useStore((s) => s.showToast)
  const [chosen, setChosen] = useState<string | null>(null)
  const [entered, setEntered] = useState<Record<string, string>>({})

  const recipe = recipeById(id)
  const back = `/eat/${recipe.id}`
  const current = recipe.id === food.recipeId ? food.ingredients.find((i) => i.id === ingredient) : undefined
  const options = current ? (SWAPS[current.id] ?? SWAPS[current.swappedFrom ?? ''] ?? []).filter((o) => o.id !== current.id) : []
  const restricted = Array.isArray(allergies) ? allergies.map((a) => String(a).toLowerCase()) : []

  if (!current || options.length === 0) {
    return (
      <div className="flex flex-col gap-step-5">
        <TextLink to={back} icon={ArrowLeft} className="self-start">{pick(lang, recipe.title)}</TextLink>
        <PageTitle>{current ? t(`Replace ${current.name.en.toLowerCase()}`, `Badilisha ${current.name.sw ?? current.name.en}`) : t('Change ingredient', 'Badilisha kiungo')}</PageTitle>
        <EmptyState icon={SearchX} title={t('No reviewed replacements for this ingredient yet.', 'Bado hakuna mbadala uliopitiwa kwa kiungo hiki.')}>
          <ButtonLink to={back} variant="secondary">{t('Keep original', 'Bakiza cha awali')}</ButtonLink>
        </EmptyState>
      </div>
    )
  }

  const priceOf = (o: (typeof options)[number]) => {
    if (o.price !== null) return o.price
    const v = entered[o.id]
    return v && !Number.isNaN(Number(v)) && Number(v) >= 0 ? Number(v) : null
  }
  const conflictOf = (o: (typeof options)[number]) => {
    if (o.conflict) return pick(lang, o.conflict)
    if (restricted.includes(o.id) || restricted.includes(o.name.en.toLowerCase())) return t(`Conflicts with a restriction you listed: ${o.name.en.toLowerCase()}.`, `Inakinzana na kikwazo ulichoorodhesha: ${o.name.sw ?? o.name.en}.`)
    return null
  }
  const oldTotal = purchaseTotal(food.ingredients)
  const diffLabel = (p: number | null) => {
    if (p === null || current.price === null) return t('Price unknown', 'Bei haijulikani')
    const d = p - current.price
    return d === 0 ? t('Same cost', 'Gharama sawa') : d < 0 ? t(`${tzs(-d)} less`, `${tzs(-d)} pungufu`) : t(`${tzs(d)} more`, `${tzs(d)} zaidi`)
  }
  const sel = options.find((o) => o.id === chosen)
  const selPrice = sel ? priceOf(sel) : null
  const newTotal = sel && selPrice !== null ? oldTotal - (current.price ?? 0) + selPrice : null
  const currentName = pick(lang, current.name)

  const use = () => {
    if (!sel) return
    swapIngredient(current.id, { id: sel.id, name: sel.name, qty: sel.qty, price: selPrice })
    showToast(t(`${sel.name.en} replaces ${current.name.en.toLowerCase()}. Recipe and basket updated.`, `${pick(lang, sel.name)} imechukua nafasi ya ${currentName}. Mapishi na kikapu vimesasishwa.`))
    nav(back)
  }

  return (
    <div className="flex flex-col gap-step-5 rail:gap-step-6 max-w-[880px]">
      <TextLink to={back} icon={ArrowLeft} className="self-start">{pick(lang, recipe.title)}</TextLink>
      <PageTitle sub={t('Reviewed alternatives that cook the same way. Nothing changes until you choose "Use replacement".', 'Mbadala uliopitiwa unaopikwa kwa njia ileile. Hakuna kinachobadilika hadi uchague "Tumia mbadala".')}>
        {t(`Replace ${current.name.en.toLowerCase()}`, `Badilisha ${currentName}`)}
      </PageTitle>

      <div className="flex items-baseline justify-between gap-step-3 border-y border-outline-variant py-step-3">
        <div><Meta>{t('Current', 'Cha sasa')}</Meta><RowTitle as="p">{currentName} · {current.qty}</RowTitle></div>
        <Mono className="!text-on-surface">{current.price !== null ? tzs(current.price) : t('Price unknown', 'Bei haijulikani')}</Mono>
      </div>

      <ul className="flex flex-col gap-step-3" aria-label={t('Reviewed alternatives', 'Mbadala uliopitiwa')}>
        {options.map((o) => {
          const conflict = conflictOf(o), p = priceOf(o), on = chosen === o.id
          return (
            <li key={o.id}>
              <button type="button" aria-pressed={on} disabled={!!conflict} aria-describedby={conflict ? `why-${o.id}` : undefined} onClick={() => setChosen(o.id)}
                className={cn('pressable w-full text-left p-step-4 rounded-panel border flex items-start gap-step-3 disabled:cursor-not-allowed', on ? 'border-primary bg-primary-container' : 'border-outline-variant bg-surface', conflict ? 'bg-surface-container' : !on && 'hover:bg-surface-container')}>
                <span className={cn('flex-1 min-w-0 flex flex-col gap-step-1', conflict && 'opacity-60')}>
                  <span className="font-title text-title-row-mobile md:text-title-row">{pick(lang, o.name)}</span>
                  <span className="font-label text-label-meta text-on-surface-variant">{pick(lang, o.availability)} · {o.qty}</span>
                  <span className="font-mono tnum text-mono-data text-on-surface">{p !== null ? `${tzs(p)} · ` : ''}{diffLabel(p)}</span>
                </span>
                {on && <Check className="w-5 h-5 shrink-0 mt-[2px] text-primary" strokeWidth={2} aria-hidden />}
                {conflict && <Ban className="w-5 h-5 shrink-0 mt-[2px] text-on-surface-variant" strokeWidth={1.75} aria-hidden />}
              </button>
              {conflict && <p id={`why-${o.id}`} className="mt-step-1 px-step-4 font-label text-label-meta text-on-surface">{t('Not available', 'Haipatikani')}: {conflict}</p>}
            </li>
          )
        })}
      </ul>

      {sel && (
        <Card key={sel.id} aria-labelledby="summary" className="enter flex flex-col gap-step-4">
          <SectionTitle id="summary">{t('Before and after', 'Kabla na baada')}</SectionTitle>
          <div aria-live="polite" className="grid grid-cols-[1fr_auto_1fr] items-center gap-step-3">
            <div><Meta>{currentName}</Meta><Mono className="!text-on-surface">{t('Purchases', 'Manunuzi')} {tzs(oldTotal)}</Mono></div>
            <ArrowRight className="w-5 h-5 text-on-surface-variant" strokeWidth={1.75} aria-hidden />
            <div><Meta>{pick(lang, sel.name)}</Meta><Mono className="!text-on-surface font-semibold">{newTotal !== null ? `${t('Purchases', 'Manunuzi')} ${tzs(newTotal)}` : t('Total unverified', 'Jumla haijathibitishwa')}</Mono></div>
          </div>
          {newTotal !== null && <Meta>{newTotal > food.budget.amount ? t(`Over your ${tzs(food.budget.amount)} limit by ${tzs(newTotal - food.budget.amount)}.`, `Imezidi kikomo chako cha ${tzs(food.budget.amount)} kwa ${tzs(newTotal - food.budget.amount)}.`) : t(`${tzs(food.budget.amount - newTotal)} remaining of ${tzs(food.budget.amount)}.`, `Inabaki ${tzs(food.budget.amount - newTotal)} kati ya ${tzs(food.budget.amount)}.`)}</Meta>}
          {sel.price === null && (
            <div className="max-w-[280px]">
              <Field label={t('Enter local price', 'Weka bei ya eneo lako')} htmlFor="swap-price" hint={t('TZS, for the quantity shown. You can also add it later.', 'TZS, kwa kiasi kilichoonyeshwa. Unaweza pia kuiweka baadaye.')}>
                <Input id="swap-price" mono type="number" inputMode="numeric" min={0} value={entered[sel.id] ?? ''} onChange={(e) => setEntered({ ...entered, [sel.id]: e.target.value })} />
              </Field>
            </div>
          )}
        </Card>
      )}

      <Notice icon={Info}>{t('Illustrative prototype prices. AfyaFlow never substitutes an ingredient for an allergy on its own; check your own restrictions.', 'Bei za mfano wa majaribio. AfyaFlow haibadilishi kiungo kwa sababu ya mzio yenyewe; angalia vikwazo vyako.')}</Notice>

      <div className="flex flex-col-reverse sm:flex-row gap-step-2 sm:gap-step-3">
        <ButtonLink to={back} variant="secondary">{t('Keep original', 'Bakiza cha awali')}</ButtonLink>
        <Button icon={Replace} onClick={use} disabled={!sel}>{t('Use replacement', 'Tumia mbadala')}</Button>
      </div>
      {!sel && <Meta>{t('Choose an alternative to see the cost before and after.', 'Chagua mbadala ili kuona gharama kabla na baada.')}</Meta>}
    </div>
  )
}
