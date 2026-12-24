import { useState } from 'react'
import { Bookmark, BookmarkCheck, BookOpen, ChevronRight, ClipboardList, LockKeyhole, Search, SearchX, WifiOff } from 'lucide-react'
import { useStore } from '../../store'
import { pick, useL, useT, type Bi } from '../../lib/i18n'
import { RECIPES, ROUTINES } from '../../data/demo'
import { PHOTOS } from '../../lib/photos'
import { Button, ButtonLink, Card, EmptyState, IconButton, Input, Meta, Mono, Notice, PageBanner, Photo, Pill, RowTitle, Switch, Tabs } from '../../ui'

type Tab = 'routines' | 'meals' | 'guides'
const GUIDES: { id: string; title: Bi; body: Bi; mb: number }[] = [
  { id: 'guide-warm-up', title: { en: 'Why a warm-up matters', sw: 'Kwa nini kupasha mwili ni muhimu' }, body: { en: 'A few minutes of slow, easy movement prepares your joints and breathing for the session. Start gently and build up.', sw: 'Dakika chache za mwendo wa polepole huandaa viungo na upumuaji wako kwa mazoezi. Anza taratibu kisha ongeza.' }, mb: 0.2 },
  { id: 'guide-rest-days', title: { en: 'Rest days are part of the plan', sw: 'Siku za kupumzika ni sehemu ya ratiba' }, body: { en: 'Rest gives your body time between sessions. A planned rest day counts towards a consistent week.', sw: 'Kupumzika huupa mwili muda kati ya mazoezi. Siku ya kupumzika iliyopangwa inahesabiwa kwenye wiki yenye mwendelezo.' }, mb: 0.2 },
  { id: 'guide-market-list', title: { en: 'Planning a market list', sw: 'Kupanga orodha ya sokoni' }, body: { en: 'Check what you already have at home, write down only what is missing and ask your vendor for today’s price before you buy.', sw: 'Angalia ulivyo navyo nyumbani, andika vinavyokosekana tu, kisha muulize muuzaji bei ya leo kabla ya kununua.' }, mb: 0.1 },
]
const size = (mb: number) => `${mb.toFixed(1)} MB`

export default function Saved() {
  const t = useT(), l = useL()
  const lang = useStore((s) => s.lang)
  const saved = useStore((s) => s.saved)
  const offlineIds = useStore((s) => s.offlineIds)
  const online = useStore((s) => s.online)
  const account = useStore((s) => s.account)
  const { toggleSaved, toggleOffline, showToast } = useStore.getState()
  const [tab, setTab] = useState<Tab>('routines')
  const [query, setQuery] = useState('')
  const [reading, setReading] = useState<string | null>(null)

  const q = query.trim().toLowerCase()
  const match = (b: Bi) => !q || b.en.toLowerCase().includes(q) || (b.sw ?? '').toLowerCase().includes(q)
  const routines = ROUTINES.filter((r) => saved.includes(r.id) && match(r.title))
  const meals = RECIPES.filter((r) => saved.includes(r.id) && match(r.title))
  const guides = GUIDES.filter((g) => match(g.title))
  const care: Bi = { en: 'Assigned recovery exercises', sw: 'Mazoezi ya urejeshaji uliyopangiwa' }
  const showCare = tab === 'routines' && account === 'neema' && match(care)
  const count = tab === 'routines' ? routines.length + (showCare ? 1 : 0) : tab === 'meals' ? meals.length : guides.length
  const remove = (id: string) => { toggleSaved(id); showToast(t('Removed from saved', 'Imeondolewa kwenye vilivyohifadhiwa')) }
  const offline = (id: string) => (
    <Switch checked={offlineIds.includes(id)} onChange={() => toggleOffline(id)} label={t('Available offline', 'Inapatikana bila mtandao')}
      description={offlineIds.includes(id) ? t('Stored on this device', 'Imehifadhiwa kwenye kifaa hiki') : !online ? t('Reconnect to download', 'Unganisha mtandao ili kupakua') : undefined}
      disabled={!online && !offlineIds.includes(id)} />
  )

  return (
    <div className="page-read flex flex-col gap-step-5">
      <PageBanner src={PHOTOS.legStretch} position="object-[50%_62%]" sub={t('Routines, meals and guides you want to find again.', 'Mazoezi, milo na miongozo unayotaka kuipata tena.')}>{l('saved')}</PageBanner>
      <div className="relative">
        <Search className="absolute left-step-4 top-1/2 -translate-y-1/2 w-5 h-5 text-on-surface-variant pointer-events-none" strokeWidth={1.75} aria-hidden />
        <Input type="search" aria-label={t('Search saved items', 'Tafuta vilivyohifadhiwa')} placeholder={t('Search saved items', 'Tafuta vilivyohifadhiwa')} value={query} onChange={(e) => setQuery(e.target.value)} className="!pl-step-12" />
      </div>
      <Tabs label={l('saved')} value={tab} onChange={setTab} tabs={[{ id: 'routines', label: t('Routines', 'Mazoezi') }, { id: 'meals', label: t('Meals', 'Milo') }, { id: 'guides', label: t('Guides', 'Miongozo') }]} />
      {!online && <Notice icon={WifiOff}>{t('You are offline. Items marked "Available offline" still open.', 'Huna mtandao. Vilivyowekwa "Inapatikana bila mtandao" bado vinafunguka.')}</Notice>}

      {count === 0 && (q
        ? <EmptyState icon={SearchX} title={t('No saved items match your search.', 'Hakuna kilichohifadhiwa kinacholingana na utafutaji wako.')}><Button variant="secondary" size="sm" onClick={() => setQuery('')}>{t('Clear search', 'Futa utafutaji')}</Button></EmptyState>
        : <EmptyState icon={Bookmark} title={t('Bookmark a routine or meal to find it here.', 'Hifadhi zoezi au mlo ili uvipate hapa.')}>
            <ButtonLink to="/move" variant="secondary" size="sm">{t('Browse routines', 'Angalia mazoezi')}</ButtonLink>
            <ButtonLink to="/eat" variant="secondary" size="sm">{t('Explore meals', 'Gundua milo')}</ButtonLink>
          </EmptyState>)}

      <div className="flex flex-col gap-step-3">
        {showCare && (
          <Card as="article" tone="teal" className="flex flex-col gap-step-3">
            <div className="flex items-start gap-step-3">
              <ClipboardList className="w-6 h-6 shrink-0 text-primary mt-[2px]" strokeWidth={1.75} aria-hidden />
              <div className="flex-1 min-w-0 flex flex-col gap-step-1">
                <RowTitle>{pick(lang, care)}</RowTitle>
                <div><Pill tone="teal" icon={LockKeyhole}>{t('Active prescription · saved copy', 'Maelekezo ya mtaalamu · nakala iliyohifadhiwa')}</Pill></div>
                <Mono>0.3 MB · {t('assigned by your physiotherapist', 'umepangiwa na mtaalamu wako wa fiziotherapia')}</Mono>
              </div>
            </div>
            <p className="font-body text-label-meta text-on-surface-variant">{t('This copy is for reading. Expired care instructions cannot start offline, so the current plan is checked online first.', 'Nakala hii ni ya kusoma. Maelekezo ya huduma yaliyoisha muda hayawezi kuanzishwa bila mtandao, kwa hiyo mpango wa sasa huhakikiwa mtandaoni kwanza.')}</p>
            {online
              ? <ButtonLink to="/recovery" variant="secondary" size="sm" iconRight={ChevronRight} className="self-start">{t('Open current plan', 'Fungua mpango wa sasa')}</ButtonLink>
              : <div className="flex flex-col gap-step-2"><Button variant="secondary" size="sm" className="self-start" disabled>{t('Start', 'Anza')}</Button><Meta>{t('Expired care instructions cannot start offline', 'Maelekezo ya huduma yaliyoisha muda hayawezi kuanzishwa bila mtandao')}</Meta></div>}
          </Card>
        )}

        {tab === 'routines' && routines.map((r) => {
          const usable = online || offlineIds.includes(r.id)
          return (
            <Card as="article" key={r.id} className="flex flex-col gap-step-3">
              <div className="flex items-start gap-step-3 md:gap-step-4">
                <Photo src={r.image} alt={r.alt} sizes="180px" className="w-20 h-20 md:w-28 md:h-20 rounded-media shrink-0" />
                <div className="flex-1 min-w-0 flex flex-col gap-step-1">
                  <RowTitle>{pick(lang, r.title)}</RowTitle>
                  <Mono>{r.minutes} {l('min')} · {size(0.4)}</Mono>
                </div>
                <IconButton icon={BookmarkCheck} label={t('Remove bookmark', 'Ondoa alamisho')} onClick={() => remove(r.id)} />
              </div>
              {/* Full card width, wrapping: beside the photo there is too little room on a 320 px phone. */}
              <div className="flex flex-wrap gap-step-1">
                {offlineIds.includes(r.id) && <Pill>{t('Steps and photo saved', 'Hatua na picha zimehifadhiwa')}</Pill>}
                <Pill>{t('Animated guide', 'Mwongozo wa michoro hai')}</Pill>
              </div>
              <div className="border-t border-outline-variant pt-step-2 flex flex-col gap-step-2">
                {offline(r.id)}
                {usable ? <ButtonLink to={`/move/${r.id}`} variant="secondary" size="sm" iconRight={ChevronRight} className="self-start">{t('Open routine', 'Fungua zoezi')}</ButtonLink>
                  : <div className="flex flex-col gap-step-2"><Button variant="secondary" size="sm" className="self-start" disabled>{t('Open routine', 'Fungua zoezi')}</Button><Meta>{t('Not downloaded. Reconnect to open it.', 'Halijapakuliwa. Unganisha mtandao ili kulifungua.')}</Meta></div>}
              </div>
            </Card>
          )
        })}

        {tab === 'meals' && meals.map((r) => (
          <Card as="article" key={r.id} className="flex flex-col gap-step-3">
            <div className="flex items-start gap-step-3 md:gap-step-4">
              <Photo src={r.image} alt={r.alt} sizes="180px" className="w-20 h-20 md:w-28 md:h-20 rounded-media shrink-0" />
              <div className="flex-1 min-w-0 flex flex-col gap-step-1">
                <RowTitle>{pick(lang, r.title)}</RowTitle>
                <Mono>{r.minutes} {l('min')} · {pick(lang, r.method)} · {size(0.4)}</Mono>
              </div>
              <IconButton icon={BookmarkCheck} label={t('Remove bookmark', 'Ondoa alamisho')} onClick={() => remove(r.id)} />
            </div>
            <div className="border-t border-outline-variant pt-step-2 flex flex-col gap-step-2">
              {offline(r.id)}
              <ButtonLink to={`/eat/${r.id}`} variant="secondary" size="sm" iconRight={ChevronRight} className="self-start">{t('Open recipe', 'Fungua mapishi')}</ButtonLink>
            </div>
          </Card>
        ))}

        {tab === 'guides' && guides.map((g) => (
          <Card as="article" key={g.id} className="flex flex-col gap-step-3">
            <div className="flex items-start gap-step-3">
              <BookOpen className="w-6 h-6 shrink-0 text-on-surface-variant mt-[2px]" strokeWidth={1.75} aria-hidden />
              <div className="flex-1 min-w-0 flex flex-col gap-step-1">
                <RowTitle>{pick(lang, g.title)}</RowTitle>
                <Mono>{size(g.mb)} · {t('general education, included with AfyaFlow', 'elimu ya jumla, imejumuishwa na AfyaFlow')}</Mono>
              </div>
              <IconButton icon={saved.includes(g.id) ? BookmarkCheck : Bookmark} aria-pressed={saved.includes(g.id)} label={saved.includes(g.id) ? t('Remove bookmark', 'Ondoa alamisho') : t('Bookmark guide', 'Hifadhi mwongozo')} onClick={() => toggleSaved(g.id)} />
            </div>
            {reading === g.id && <p id={`${g.id}-body`} className="enter font-body text-body-reading text-on-surface max-w-[65ch]">{pick(lang, g.body)}</p>}
            <div className="border-t border-outline-variant pt-step-2 flex flex-col gap-step-2">
              {offline(g.id)}
              <Button variant="secondary" size="sm" icon={BookOpen} className="self-start" aria-expanded={reading === g.id} aria-controls={`${g.id}-body`} onClick={() => setReading(reading === g.id ? null : g.id)}>{reading === g.id ? t('Close guide', 'Funga mwongozo') : t('Read guide', 'Soma mwongozo')}</Button>
            </div>
          </Card>
        ))}
      </div>
      <Meta>{t('Data sizes are approximate examples.', 'Ukubwa wa data ni mifano ya makadirio.')}</Meta>
    </div>
  )
}
