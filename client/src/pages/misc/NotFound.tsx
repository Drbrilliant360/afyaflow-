import { useLocation } from 'react-router-dom'
import { ArrowLeft, SearchX } from 'lucide-react'
import { useStore } from '../../store'
import { useT } from '../../lib/i18n'
import { Button, ButtonLink, PageTitle } from '../../ui'

/** An address that leads nowhere. Says so, and offers the places people most likely wanted. */
export default function NotFound() {
  const t = useT()
  const { pathname } = useLocation()
  const signedIn = useStore((s) => s.auth.signedIn && s.auth.onboarded)
  return (
    <div className="max-w-form mx-auto px-step-4 md:px-step-8 py-step-12 md:py-step-24 flex flex-col items-start gap-step-5">
      <SearchX className="w-8 h-8 text-primary" strokeWidth={1.75} aria-hidden />
      <PageTitle sub={<>{t('Nothing lives at this address:', 'Hakuna kitu kwenye anwani hii:')} <span className="font-mono text-mono-data break-all">{pathname}</span>. {t('The link may be old or mistyped.', 'Huenda kiungo ni cha zamani au kimeandikwa vibaya.')}</>}>
        {t('We could not find that page', 'Hatukupata ukurasa huo')}
      </PageTitle>
      <div className="flex flex-wrap gap-step-2">
        {signedIn ? <ButtonLink to="/today">{t('Go to Today', 'Nenda Leo')}</ButtonLink> : <ButtonLink to="/">{t('Go to the start page', 'Nenda ukurasa wa mwanzo')}</ButtonLink>}
        <Button variant="secondary" icon={ArrowLeft} onClick={() => window.history.back()}>{t('Go back', 'Rudi')}</Button>
      </div>
    </div>
  )
}
