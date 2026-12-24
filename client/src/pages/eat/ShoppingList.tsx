import { useState, type FormEvent } from 'react'
import { CalendarPlus, House, LockKeyhole, Plus, ShoppingBasket, Trash2, TriangleAlert, Wallet, WifiOff } from 'lucide-react'
import { shoppingEstimate, useStore, type ShopItem } from '../../store'
import { pick, tzs, useL, useT, type Bi } from '../../lib/i18n'
import { recipeById } from '../../data/demo'
import ReceiptPhotos from './ReceiptPhotos'
import { Button, ButtonLink, Card, Chip, cn, Dialog, EmptyState, Field, focusFirstInvalid, IconButton, Input, Meta, Mono, Notice, RowTitle, Select, TextButton, TextLink } from '../../ui'

const GROUPS: { id: ShopItem['group']; label: Bi }[] = [
  { id: 'Vegetables', label: { en: 'Vegetables', sw: 'Mboga' } },
  { id: 'Protein', label: { en: 'Protein', sw: 'Protini' } },
  { id: 'Pantry', label: { en: 'Pantry', sw: 'Stoo ya jikoni' } },
]
const num = (v: string) => (v !== '' && !Number.isNaN(Number(v)) && Number(v) >= 0 ? Number(v) : null)

/** Shopping list content, rendered inside the Eat page's "Shopping list" tab. */
export default function ShoppingList() {
  const t = useT()
  const lang = useStore((s) => s.lang), online = useStore((s) => s.online)
  const { shopping: items, budget, receiptTotal, recipeId } = useStore((s) => s.food)
  const update = useStore((s) => s.updateShopItem), remove = useStore((s) => s.removeShopItem)
  const setReceiptTotal = useStore((s) => s.setReceiptTotal), showToast = useStore((s) => s.showToast)
  const [dialog, setDialog] = useState<null | 'add' | 'budget'>(null)
  const [receipt, setReceipt] = useState(receiptTotal?.toString() ?? '')
  const [receiptTried, setReceiptTried] = useState(false)
  const receiptBad = receipt !== '' && num(receipt) === null
  const recipe = recipeById(recipeId)

  if (items.length === 0) {
    return (
      <>
        <EmptyState icon={ShoppingBasket} title={t('Your shopping list is empty.', 'Orodha yako ya manunuzi haina kitu.')}>
          <ButtonLink to={`/eat/${recipe.id}`}>{t(`Open ${recipe.title.en}`, `Fungua ${pick(lang, recipe.title)}`)}</ButtonLink>
          <Button variant="secondary" icon={Plus} onClick={() => setDialog('add')}>{t('Add item', 'Ongeza bidhaa')}</Button>
        </EmptyState>
        <AddItem open={dialog === 'add'} onClose={() => setDialog(null)} />
      </>
    )
  }

  const toBuy = items.filter((i) => !i.haveIt)
  const unpriced = toBuy.filter((i) => i.actual === null && i.estimate === null).length
  const estimated = toBuy.reduce((n, i) => n + (i.estimate ?? 0), 0)
  const spent = toBuy.reduce((n, i) => n + (i.actual ?? 0), 0)
  const expected = Math.max(shoppingEstimate(items), receiptTotal ?? 0)
  const over = expected - budget.amount
  const example = toBuy[0]

  return (
    <div className="grid grid-cols-1 rail:grid-cols-12 gap-step-5 rail:gap-step-8 items-start">
      <div className="rail:col-span-8 flex flex-col gap-step-5">
        {!online && <Notice icon={WifiOff} role="status">{t('You are offline. Your list is saved on this device and will sync when you reconnect.', 'Huna mtandao. Orodha yako imehifadhiwa kwenye kifaa hiki na itatumwa ukirudi mtandaoni.')}</Notice>}

        {GROUPS.map((g) => {
          const rows = items.filter((i) => i.group === g.id)
          if (rows.length === 0) return null
          return (
            <section key={g.id} aria-labelledby={`grp-${g.id}`} className="flex flex-col">
              <RowTitle as="h2" className="pb-step-2 border-b border-outline-variant"><span id={`grp-${g.id}`}>{pick(lang, g.label)}</span></RowTitle>
              <ul className="divide-y divide-outline-variant">
                {rows.map((i) => {
                  const name = lang === 'sw' && i.nameSw ? i.nameSw : i.name
                  return (
                    <li key={i.id} className="py-step-3 flex flex-col gap-step-3">
                      <div className="flex items-start gap-step-3">
                        <label className="flex-1 min-w-0 flex items-start gap-step-3 min-h-[44px] cursor-pointer">
                          <input type="checkbox" checked={i.bought} disabled={i.haveIt} onChange={(e) => update(i.id, { bought: e.target.checked })} className="mt-[2px] w-6 h-6 rounded-tick border-outline text-primary focus:ring-primary disabled:opacity-45" />
                          <span className="min-w-0 flex flex-col">
                            <span className={cn('font-title text-title-row-mobile md:text-title-row', (i.bought || i.haveIt) && 'line-through text-on-surface-variant')}>{name}</span>
                            <span className="font-label text-label-meta text-on-surface-variant">{i.qty}{i.bought ? ` · ${t('Bought', 'Imenunuliwa')}` : ''}{i.haveIt ? ` · ${t('Not counted', 'Haihesabiwi')}` : ''}</span>
                          </span>
                        </label>
                        <div className="shrink-0 text-right">
                          <Meta>{t('Estimate', 'Makadirio')}</Meta>
                          <Mono className="!text-on-surface">{i.estimate !== null ? tzs(i.estimate) : t('Unknown', 'Haijulikani')}</Mono>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-end gap-step-2 pl-[36px]">
                        <div className="w-[152px]">
                          <Field label={t('Actual spend', 'Kiasi halisi')} htmlFor={`act-${i.id}`}>
                            <Input id={`act-${i.id}`} mono type="number" inputMode="numeric" min={0} placeholder="TZS" disabled={i.haveIt} value={i.actual ?? ''} onChange={(e) => update(i.id, { actual: num(e.target.value) })} />
                          </Field>
                        </div>
                        <Chip icon={House} selected={i.haveIt} onClick={() => update(i.id, { haveIt: !i.haveIt, bought: false })}>{t('Already have this', 'Tayari ninayo')}</Chip>
                        <IconButton icon={Trash2} label={t(`Remove ${i.name}`, `Ondoa ${name}`)} onClick={() => { const at = items.indexOf(i); remove(i.id); showToast(t(`${i.name} removed from your list`, `${name} imeondolewa kwenye orodha yako`), 'success', () => useStore.getState().restoreShopItem(i, at)) }} />
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}

        <div className="flex flex-wrap gap-step-2">
          <Button variant="secondary" icon={Plus} onClick={() => setDialog('add')}>{t('Add item', 'Ongeza bidhaa')}</Button>
          <ButtonLink to="/calendar" variant="secondary" icon={CalendarPlus}>{t('Plan another meal', 'Panga mlo mwingine')}</ButtonLink>
        </div>
      </div>

      <Card as="aside" aria-label={t('List totals', 'Jumla za orodha')} className="rail:col-span-4 rail:sticky rail:top-[96px] flex flex-col gap-step-4">
        <dl aria-live="polite" className="flex flex-col divide-y divide-outline-variant border-b border-outline-variant">
          <Total label={t('Budget', 'Bajeti')} value={tzs(budget.amount)} />
          <Total label={t('Estimated', 'Makadirio')} value={tzs(estimated)} />
          <Total label={t('Spent so far', 'Umetumia hadi sasa')} value={tzs(spent)} />
          {receiptTotal !== null && <Total label={t('Receipt total', 'Jumla ya risiti')} value={tzs(receiptTotal)} />}
          <Total strong danger={over > 0} label={over > 0 ? t('Over budget by', 'Imezidi bajeti kwa') : t('Remaining', 'Inayobaki')} value={tzs(Math.abs(over))} />
        </dl>
        {unpriced > 0 && <Meta>{t(`Total unverified: ${unpriced} item(s) have no price yet.`, `Jumla haijathibitishwa: bidhaa ${unpriced} hazina bei bado.`)}</Meta>}
        {over > 0 && (
          <div role="status" className="flex flex-col gap-step-1">
            <p className="flex items-start gap-step-2 font-label text-label-meta text-danger"><TriangleAlert className="w-4 h-4 shrink-0 mt-[2px]" strokeWidth={1.75} aria-hidden />{t('Your list costs more than your budget.', 'Orodha yako inagharimu zaidi ya bajeti yako.')}</p>
            <TextLink to={`/eat/${recipe.id}`} className="self-start">{t('Review costs', 'Pitia gharama')}</TextLink>
          </div>
        )}
        <Button variant="secondary" icon={Wallet} onClick={() => setDialog('budget')}>{t('Edit budget', 'Badili bajeti')}</Button>

        <form className="flex flex-col gap-step-2 border-t border-outline-variant pt-step-4" noValidate onSubmit={(e) => { e.preventDefault(); if (receiptBad || (receipt === '' && receiptTotal === null)) { setReceiptTried(true); focusFirstInvalid(e.currentTarget); return } setReceiptTried(false); setReceiptTotal(num(receipt)); showToast(num(receipt) === null ? t('Receipt total cleared', 'Jumla ya risiti imefutwa') : t('Receipt total saved', 'Jumla ya risiti imehifadhiwa')) }}>
          <Field label={t('Receipt total', 'Jumla ya risiti')} htmlFor="receipt" optional={t('optional', 'si lazima')} error={receiptBad ? t('Enter the total as a number, 0 or more.', 'Weka jumla kwa namba, 0 au zaidi.') : receiptTried && receipt === '' ? t('Enter the total from your receipt first.', 'Weka kwanza jumla iliyo kwenye risiti yako.') : undefined}>
            <Input id="receipt" mono type="number" inputMode="numeric" min={0} placeholder="TZS" value={receipt} onChange={(e) => setReceipt(e.target.value)} />
          </Field>
          <Button type="submit">{t('Save receipt total', 'Hifadhi jumla ya risiti')}</Button>
        </form>

        <ReceiptPhotos />

        <Notice icon={LockKeyhole} className="bg-transparent border-0 !p-0">{t('Your purchase history stays private. Receipt totals and photos are not shared with a clinic or anyone else.', 'Historia yako ya manunuzi ni ya faragha. Jumla na picha za risiti hazishirikishwi na kliniki wala mtu mwingine.')}</Notice>
        <Meta>{t('Illustrative prototype prices', 'Bei za mfano wa majaribio')}</Meta>
        {example && (over > 0
          ? <TextButton className="self-start !text-on-surface-variant" onClick={() => { update(example.id, { actual: null, bought: false }); setReceiptTotal(null); setReceipt('') }}>{t('Clear over-budget example', 'Ondoa mfano wa kuzidi bajeti')}</TextButton>
          : <TextButton className="self-start !text-on-surface-variant" onClick={() => update(example.id, { actual: budget.amount + 1200, bought: true })}>{t('Show over-budget example', 'Onyesha mfano wa kuzidi bajeti')}</TextButton>)}
      </Card>

      <AddItem open={dialog === 'add'} onClose={() => setDialog(null)} />
      <EditBudget key={`${budget.amount}-${budget.people}`} open={dialog === 'budget'} onClose={() => setDialog(null)} />
    </div>
  )
}

function Total({ label, value, strong, danger }: { label: string; value: string; strong?: boolean; danger?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-step-3 py-step-3">
      <dt className={cn('font-label text-label-meta', danger ? 'text-danger' : 'text-on-surface-variant')}>{label}</dt>
      <dd className={cn('font-mono tnum text-mono-data', danger ? 'text-danger' : 'text-on-surface', strong && 'font-semibold')}>{value}</dd>
    </div>
  )
}

function AddItem({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT(), l = useL()
  const lang = useStore((s) => s.lang)
  const items = useStore((s) => s.food.shopping)
  const add = useStore((s) => s.addShopItem), update = useStore((s) => s.updateShopItem), showToast = useStore((s) => s.showToast)
  const [f, setF] = useState({ name: '', qty: '', group: 'Pantry' as ShopItem['group'], price: '' })
  const [tried, setTried] = useState(false)
  const badPrice = f.price !== '' && num(f.price) === null
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const name = f.name.trim(), qty = f.qty.trim(), price = num(f.price)
    if (!name || badPrice) { setTried(true); focusFirstInvalid(e.currentTarget); return }
    setTried(false)
    const twin = items.find((i) => i.name.toLowerCase() === name.toLowerCase() || i.nameSw?.toLowerCase() === name.toLowerCase())
    if (twin) {
      update(twin.id, { qty: qty ? `${twin.qty} + ${qty}` : twin.qty, estimate: price === null ? twin.estimate : (twin.estimate ?? 0) + price, haveIt: false })
      showToast(t('Merged with the same item already on your list', 'Imeunganishwa na bidhaa ileile iliyopo kwenye orodha'))
    } else {
      add({ name, qty: qty || '1', group: f.group, estimate: price, actual: null, bought: false, haveIt: false })
      showToast(t('Item added', 'Bidhaa imeongezwa'))
    }
    setF({ name: '', qty: '', group: 'Pantry', price: '' })
    onClose()
  }
  return (
    <Dialog open={open} onClose={() => { setTried(false); onClose() }} title={t('Add item', 'Ongeza bidhaa')}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-step-4">
        <Field label={t('Item', 'Bidhaa')} htmlFor="add-name" error={tried && !f.name.trim() ? t('Enter the item name.', 'Weka jina la bidhaa.') : undefined}><Input id="add-name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t('Amount', 'Kiasi')} htmlFor="add-qty" hint={t('e.g. 1 bunch, 500 g', 'mf. fungu 1, g 500')}><Input id="add-qty" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></Field>
        <Field label={t('Group', 'Kundi')} htmlFor="add-group">
          <Select id="add-group" value={f.group} onChange={(e) => setF({ ...f, group: e.target.value as ShopItem['group'] })}>
            {GROUPS.map((g) => <option key={g.id} value={g.id}>{pick(lang, g.label)}</option>)}
          </Select>
        </Field>
        <Field label={t('Estimated price', 'Bei ya makadirio')} htmlFor="add-price" error={tried && badPrice ? t('Enter the price as a number, 0 or more.', 'Weka bei kwa namba, 0 au zaidi.') : undefined} optional={t('optional', 'si lazima')} hint={t('TZS. Leave empty if you do not know it.', 'TZS. Acha wazi kama huijui.')}><Input id="add-price" mono type="number" inputMode="numeric" min={0} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-step-2">
          <Button variant="secondary" onClick={onClose}>{l('cancel')}</Button>
          <Button type="submit" icon={Plus}>{t('Add item', 'Ongeza bidhaa')}</Button>
        </div>
      </form>
    </Dialog>
  )
}

function EditBudget({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT(), l = useL()
  const budget = useStore((s) => s.food.budget), setBudget = useStore((s) => s.setBudget), showToast = useStore((s) => s.showToast)
  const [amount, setAmount] = useState(String(budget.amount))
  const [people, setPeople] = useState(String(budget.people))
  const a = num(amount), p = Number(people)
  const valid = a !== null && a > 0 && Number.isInteger(p) && p >= 1 && p <= 6
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!valid || a === null) return
    setBudget({ amount: a, people: p })
    showToast(t('Changes saved', 'Mabadiliko yamehifadhiwa'))
    onClose()
  }
  return (
    <Dialog open={open} onClose={onClose} title={t('Edit budget', 'Badili bajeti')}>
      <form onSubmit={submit} className="flex flex-col gap-step-4">
        <Field label={t('Meal limit (TZS)', 'Kikomo cha mlo (TZS)')} htmlFor="bud-amount" error={a === null || a <= 0 ? t('Enter an amount above 0.', 'Weka kiasi kinachozidi 0.') : undefined}><Input id="bud-amount" mono type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label={t('People (1–6)', 'Watu (1–6)')} htmlFor="bud-people" error={!(Number.isInteger(p) && p >= 1 && p <= 6) ? t('Enter a whole number from 1 to 6.', 'Weka namba kamili kati ya 1 na 6.') : undefined}><Input id="bud-people" mono type="number" inputMode="numeric" min={1} max={6} value={people} onChange={(e) => setPeople(e.target.value)} /></Field>
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-step-2">
          <Button variant="secondary" onClick={onClose}>{l('cancel')}</Button>
          <Button type="submit" disabled={!valid}>{l('saveChanges')}</Button>
        </div>
      </form>
    </Dialog>
  )
}
