import { Mic, ShieldCheck, Volume2 } from 'lucide-react'
import { useT } from '../../lib/i18n'
import { COMMANDS, type Intent } from '../../lib/voiceCommands'
import { Dialog, Button, Meta, Notice, RowTitle } from '../../ui'

/** What each spoken command does. Also read by the explanation shown before the microphone is first used. */
export function useCommandList() {
  const t = useT()
  const does: Record<Exclude<Intent, 'safety'>, string> = {
    pause: t('Pauses the session and the timer', 'Husitisha mazoezi na kipima muda'),
    resume: t('Continues after a pause', 'Huendelea baada ya kusitisha'),
    next: t('Goes to the next step', 'Huenda hatua inayofuata'),
    repeat: t('Starts this step again', 'Huanza hatua hii upya'),
    stop: t('Opens the stop window, where you choose to save or exit', 'Hufungua dirisha la kumaliza, ambapo unachagua kuhifadhi au kuondoka'),
    instructions: t('Shows the instructions for this step and reads them again', 'Huonyesha maelekezo ya hatua hii na kuyasoma tena'),
    louder: t('Turns the music up', 'Huongeza sauti ya muziki'),
    quieter: t('Turns the music down', 'Hupunguza sauti ya muziki'),
  }
  return (Object.keys(COMMANDS) as Exclude<Intent, 'safety'>[]).map((k) => ({ id: k, en: COMMANDS[k].en.slice(0, 3), sw: COMMANDS[k].sw.slice(0, 2), does: does[k] }))
}

export function CommandTable() {
  const t = useT()
  const rows = useCommandList()
  return (
    <table className="w-full text-left font-label text-label-meta">
      <caption className="sr-only">{t('Voice commands', 'Amri za sauti')}</caption>
      <thead><tr className="border-b border-outline-variant text-on-surface-variant"><th scope="col" className="py-step-2 pr-step-2 font-medium">English</th><th scope="col" className="py-step-2 pr-step-2 font-medium">Kiswahili</th><th scope="col" className="py-step-2 font-medium">{t('What it does', 'Inachofanya')}</th></tr></thead>
      <tbody className="divide-y divide-outline-variant">
        {rows.map((r) => (
          <tr key={r.id} className="align-top"><td className="py-step-2 pr-step-2 text-on-surface">{r.en.join(', ')}</td><td className="py-step-2 pr-step-2 text-on-surface">{r.sw.join(', ')}</td><td className="py-step-2 text-on-surface-variant">{r.does}</td></tr>
        ))}
        <tr className="align-top"><td className="py-step-2 pr-step-2 text-on-surface">it hurts, pain, help</td><td className="py-step-2 pr-step-2 text-on-surface">naumia, maumivu, msaada</td><td className="py-step-2 text-on-surface-variant">{t('Pauses at once and shows “Report discomfort”', 'Husitisha papo hapo na kuonyesha “Ripoti usumbufu”')}</td></tr>
      </tbody>
    </table>
  )
}

export const VoicePrivacy = () => {
  const t = useT()
  return (
    <Notice icon={ShieldCheck}>
      {t('Voice control uses your browser’s speech recognition. In Chrome, the browser sends the sound from your microphone to its own speech service to turn it into text. AfyaFlow does not record or store audio, and it keeps no transcript: it only reacts to the commands listed here.',
        'Amri za sauti hutumia utambuzi wa sauti wa kivinjari chako. Kwenye Chrome, kivinjari hutuma sauti ya kipaza sauti chako kwa huduma yake ya utambuzi ili kuibadilisha kuwa maandishi. AfyaFlow hairekodi wala kuhifadhi sauti, na haihifadhi maandishi yake: huitikia tu amri zilizoorodheshwa hapa.')}
    </Notice>
  )
}

/** Help for sound, spoken instructions and voice control. Opened from the player and from Settings. */
export function VoiceHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT()
  const part = 'flex flex-col gap-step-2'
  const list = 'list-disc pl-step-5 flex flex-col gap-step-1 font-body text-label-meta text-on-surface-variant'
  return (
    <Dialog side open={open} onClose={onClose} title={t('Voice and sound', 'Sauti na amri za sauti')} footer={<Button variant="secondary" onClick={onClose}>{t('Close', 'Funga')}</Button>}>
      <section className={part}>
        <RowTitle as="h3"><Volume2 className="inline w-5 h-5 mr-step-2 -mt-[2px] text-on-surface-variant" strokeWidth={1.75} aria-hidden />{t('Spoken instructions', 'Maelekezo ya sauti')}</RowTitle>
        <ul className={list}>
          <li>{t('Your device reads out each step and its cue, tells you what is next, and says when a long step is halfway and has 10 seconds left.', 'Kifaa chako husoma kila hatua na maelekezo yake, hukuambia kinachofuata, na husema hatua ndefu inapofika nusu na zinapobaki sekunde 10.')}</li>
          <li>{t('Everything that is spoken is also on screen. Captions work separately.', 'Kila kinachosemwa kinaonekana pia kwenye skrini. Manukuu hufanya kazi kivyake.')}</li>
          <li>{t('The music becomes quieter while an instruction is spoken.', 'Muziki hupungua sauti wakati maelekezo yanasemwa.')}</li>
        </ul>
      </section>
      <section className={part}>
        <RowTitle as="h3"><Mic className="inline w-5 h-5 mr-step-2 -mt-[2px] text-on-surface-variant" strokeWidth={1.75} aria-hidden />{t('Voice commands', 'Amri za sauti')}</RowTitle>
        <Meta>{t('Say one command on its own. Ordinary talk is ignored.', 'Sema amri moja peke yake. Mazungumzo ya kawaida hupuuzwa.')}</Meta>
        <CommandTable />
      </section>
      <VoicePrivacy />
      <section className={part}>
        <RowTitle as="h3">{t('If something does not work', 'Kama kitu hakifanyi kazi')}</RowTitle>
        <ul className={list}>
          <li>{t('No Kiswahili voice: many phones and computers have none. Instructions stay on screen, and you can choose “Speak in English instead”. You can add voices in your device’s text-to-speech settings.', 'Hakuna sauti ya Kiswahili: simu na kompyuta nyingi hazina. Maelekezo yanabaki kwenye skrini, na unaweza kuchagua “Soma kwa Kiingereza badala yake”. Unaweza kuongeza sauti kwenye mipangilio ya usomaji wa maandishi ya kifaa chako.')}</li>
          <li>{t('Nothing is spoken: check that your device is not on silent, and that “Mute” is off in the session.', 'Hakuna kinachosemwa: hakikisha kifaa chako hakiko kimya, na kwamba “Zima sauti” haijawashwa kwenye mazoezi.')}</li>
          <li>{t('Microphone blocked: allow the microphone for this site in your browser’s site settings, then turn voice control on again.', 'Kipaza sauti kimezuiwa: ruhusu kipaza sauti kwa tovuti hii kwenye mipangilio ya kivinjari, kisha washa amri za sauti tena.')}</li>
          <li>{t('Voice control is missing: it works in Chrome, Edge and Safari, and not in Firefox. Kiswahili commands depend on your browser; if it cannot listen in Kiswahili, the English commands are used.', 'Amri za sauti hazipo: zinafanya kazi kwenye Chrome, Edge na Safari, si Firefox. Amri za Kiswahili hutegemea kivinjari chako; kisipoweza kusikiliza Kiswahili, amri za Kiingereza hutumika.')}</li>
        </ul>
      </section>
    </Dialog>
  )
}
