import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bookmark, BookmarkCheck, Play, Search, SearchX } from 'lucide-react'
import { useStore } from '../../store'
import { pick, useL, useT } from '../../lib/i18n'
import { PLACE_LABEL, ROUTINES, routineById, type Place, type Routine } from '../../data/demo'
import { PHOTOS } from '../../lib/photos'
import { Button, ButtonLink, Card, Chip, EmptyState, IconButton, Input, Meta, Mono, PageBanner, Photo, RowTitle, SectionTitle, Tabs, TextButton } from '../../ui'
import { SharedPhoto, useOpenPhoto } from '../../ui/motion'

type Tab = 'for-you' | 'browse' | 'saved'
type Dur = 'any' | '10' | '15' | '30'
const DUR: { id: Dur; en: string; sw: string; max: number }[] = [
  { id: 'any', en: 'Any length', sw: 'Muda wowote', max: 999 },
  { id: '10', en: 'Up to 10 min', sw: 'Hadi dak 10', max: 10 },
  { id: '15', en: 'Up to 15 min', sw: 'Hadi dak 15', max: 15 },
  { id: '30', en: 'Up to 30 min', sw: 'Hadi dak 30', max: 30 },
]

/** M01 · Move. One featured routine, then compact media rows. */
export default function Move() {
  const openPhoto = useOpenPhoto()
  const t = useT(), l = useL()
  const lang = useStore((s) => s.lang)
  const today = useStore((s) => s.today)
  const saved = useStore((s) => s.saved)
  const toggleSaved = useStore((s) => s.toggleSaved)
  const showToast = useStore((s) => s.showToast)
  const urgent = useStore((s) => s.urgent)
  const [tab, setTab] = useState<Tab>('for-you')
  const [q, setQ] = useState('')
  const [dur, setDur] = useState<Dur>('any')
  const [place, setPlace] = useState<Place | null>(null)
  const [noEquip, setNoEquip] = useState(false)
  const [beginner, setBeginner] = useState(false)
  const filtered = !!q || dur !== 'any' || !!place || noEquip || beginner
  const clear = () => { setQ(''); setDur('any'); setPlace(null); setNoEquip(false); setBeginner(false) }

  const featured = routineById(today.routineId)
  const results = useMemo(() => {
    const max = DUR.find((d) => d.id === dur)!.max
    const needle = q.trim().toLowerCase()
    return ROUTINES.filter((r) =>
      (tab !== 'saved' || saved.includes(r.id)) &&
      (tab !== 'for-you' || filtered || r.id !== featured.id) &&
      r.minutes <= max && (!place || r.place === place) && (!noEquip || r.equipment.en === 'No equipment') && (!beginner || r.experience === 'Beginner') &&
      (!needle || r.title.en.toLowerCase().includes(needle) || (r.title.sw ?? '').toLowerCase().includes(needle)))
  }, [tab, saved, q, dur, place, noEquip, beginner, filtered, featured.id])

  const meta = (r: Routine, full: boolean) => [`${r.minutes} ${l('min')}`, pick(lang, PLACE_LABEL[r.place]), pick(lang, r.equipment), ...(full ? [r.format === 'video' ? t('Recorded instructor', 'Mwalimu aliyerekodiwa') : t('Illustrated steps', 'Hatua kwa picha'), 'EN / SW'] : [])].join(' · ')
  const bookmark = (r: Routine) => {
    const on = saved.includes(r.id)
    return <IconButton icon={on ? BookmarkCheck : Bookmark} aria-pressed={on} label={`${on ? t('Remove bookmark', 'Ondoa alamisho') : t('Bookmark', 'Alamisha')}: ${pick(lang, r.title)}`} onClick={() => { toggleSaved(r.id); showToast(on ? t('Removed from Saved', 'Imeondolewa kwenye Vilivyohifadhiwa') : t('Saved', 'Imehifadhiwa')) }} className={on ? '!bg-primary-container !border-primary !text-primary' : ''} />
  }

  return (
    <div className="flex flex-col gap-step-5 rail:gap-step-6">
      <header className="flex flex-col gap-step-3 rail:gap-step-4">
        <PageBanner src={PHOTOS.kettlebell} position="object-[50%_12%]">{l('move')}</PageBanner>
        <Tabs label={t('Move sections', 'Sehemu za mazoezi')} value={tab} onChange={setTab} tabs={[{ id: 'for-you', label: t('For you', 'Kwa ajili yako') }, { id: 'browse', label: t('Browse', 'Vinjari') }, { id: 'saved', label: l('saved') }]} />
      </header>

      <section aria-label={t('Search and filters', 'Tafuta na vichujio')} className="flex flex-col gap-step-3">
        <div className="relative max-w-md">
          <Search className="w-5 h-5 text-on-surface-variant absolute left-step-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} aria-hidden />
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Find an exercise or routine', 'Tafuta zoezi au ratiba')} aria-label={t('Find an exercise or routine', 'Tafuta zoezi au ratiba')} className="!pl-step-12" />
        </div>
        <div className="flex flex-wrap items-center gap-step-2">
          {DUR.filter((d) => d.id !== 'any').map((d) => <Chip key={d.id} selected={dur === d.id} onClick={() => setDur(dur === d.id ? 'any' : d.id)}>{pick(lang, d)}</Chip>)}
          {(['Home', 'Gym', 'Office'] as Place[]).map((p) => <Chip key={p} selected={place === p} onClick={() => setPlace(place === p ? null : p)}>{pick(lang, PLACE_LABEL[p])}</Chip>)}
          <Chip selected={noEquip} onClick={() => setNoEquip(!noEquip)}>{l('noEquipment')}</Chip>
          <Chip selected={beginner} onClick={() => setBeginner(!beginner)}>{t('Beginner', 'Mwanzo')}</Chip>
          {filtered && <TextButton onClick={clear} className="px-step-2">{t('Clear filters', 'Ondoa vichujio')}</TextButton>}
        </div>
        <p className="sr-only" role="status">{t(`${results.length} routines shown`, `Ratiba ${results.length} zinaonyeshwa`)}</p>
      </section>

      {tab === 'for-you' && !filtered && !urgent && (
        <Card as="article" elevated aria-labelledby="featured">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-step-4 md:gap-step-6 items-center">
            <div className="md:col-span-5"><SharedPhoto name={`routine-${featured.id}`}><Photo src={featured.image} alt={featured.alt} className="w-full h-[176px] md:h-auto md:aspect-video rounded-media" /></SharedPhoto></div>
            <div className="md:col-span-7 flex flex-col gap-step-3">
              <Meta className="!text-primary">{t('Recommended for your morning', 'Inapendekezwa kwa asubuhi yako')}</Meta>
              <h2 id="featured" className="font-headline text-headline-section-mobile md:text-headline-section">{pick(lang, featured.title)}</h2>
              <Mono>{meta(featured, true)}</Mono>
              <div className="flex items-center gap-step-3 pt-step-1">
                <ButtonLink {...openPhoto(`/move/${featured.id}`)} icon={Play} className="flex-1 sm:flex-none">{t('Preview session', 'Angalia muhtasari')}</ButtonLink>
                {bookmark(featured)}
              </div>
            </div>
          </div>
        </Card>
      )}

      <section aria-labelledby="routines" className="flex flex-col gap-step-4">
        <SectionTitle id="routines">{tab === 'saved' ? t('Saved routines', 'Ratiba zilizohifadhiwa') : filtered ? t('Results', 'Matokeo') : t('More routines', 'Ratiba zaidi')}</SectionTitle>
        {results.length === 0 ? (
          tab === 'saved' && !filtered
            ? <EmptyState icon={Bookmark} title={t('Bookmark a routine to find it here.', 'Alamisha ratiba ili uipate hapa.')}><Button variant="secondary" size="sm" onClick={() => setTab('browse')}>{t('Browse routines', 'Vinjari ratiba')}</Button></EmptyState>
            : <EmptyState icon={SearchX} title={t('No routines match these filters.', 'Hakuna ratiba inayolingana na vichujio hivi.')}><Button variant="secondary" size="sm" onClick={() => setDur('any')}>{t('Try a different duration', 'Jaribu muda tofauti')}</Button><Button variant="ghost" size="sm" onClick={clear}>{t('Clear filters', 'Ondoa vichujio')}</Button></EmptyState>
        ) : (
          <ul className="flex flex-col divide-y divide-outline-variant border border-outline-variant bg-surface rounded-panel overflow-hidden">
            {results.map((r) => (
              <li key={r.id} className="p-step-3 md:p-step-4 flex items-center justify-between gap-step-3 md:gap-step-4 hover:bg-surface-container transition-colors duration-press">
                <Link {...openPhoto(`/move/${r.id}`)} className="flex items-center gap-step-3 md:gap-step-4 min-w-0 flex-1 rounded-control">
                  <SharedPhoto name={`routine-${r.id}`}><Photo src={r.image} alt="" sizes="180px" className="w-20 md:w-28 aspect-video rounded-control shrink-0" /></SharedPhoto>
                  <span className="min-w-0 flex flex-col gap-step-1">
                    <RowTitle as="span" className="line-clamp-2">{pick(lang, r.title)}</RowTitle>
                    <Mono as="span" className="md:hidden">{meta(r, false)}</Mono>
                    <Mono as="span" className="hidden md:block">{meta(r, true)}</Mono>
                  </span>
                </Link>
                {bookmark(r)}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
