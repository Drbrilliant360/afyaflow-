/**
 * Delivery of one-time codes. The API only knows the `Notifier` interface;
 * which provider sends the SMS or email is chosen here from the environment.
 *
 * To add a provider: implement `Notifier`, return it from `createNotifier`,
 * and document its env vars. `send` must throw when the message was not accepted.
 */
import type { Config } from '../config.ts'

export interface CodeMessage {
  channel: 'sms' | 'email'
  /** Normalised contact: E.164 phone number or lower-case email address. */
  to: string
  code: string
  lang: 'en' | 'sw'
  expiresInMinutes: number
}

export interface Notifier {
  /** False when nothing can actually reach a person (console sender). */
  readonly delivers: boolean
  send(message: CodeMessage): Promise<void>
}

export function codeText(m: CodeMessage): string {
  return m.lang === 'sw'
    ? `AfyaFlow: namba yako ya uthibitisho ni ${m.code}. Inaisha baada ya dakika ${m.expiresInMinutes}. Usimpe mtu yeyote.`
    : `AfyaFlow: your code is ${m.code}. It expires in ${m.expiresInMinutes} minutes. Do not share it.`
}

/** Shows enough of a contact to recognise it, never all of it. */
export function maskContact(contact: string): string {
  if (contact.includes('@')) return contact.replace(/^(.).*(@.*)$/, '$1•••$2')
  return `${contact.slice(0, 4)} ••• ••• •${contact.slice(-2)}`
}

/** Development sender: prints the code to the server console. Sends nothing. */
export function consoleNotifier(printCode: boolean): Notifier {
  return {
    delivers: false,
    async send(m) {
      if (printCode) console.log(`[notify:console] ${m.channel} to ${m.to}: ${codeText(m)}`)
      else console.log(`[notify:console] code issued for ${maskContact(m.to)} (not delivered: no provider configured)`)
    },
  }
}

/**
 * Generic provider: POSTs `{ channel, to, text, code, lang }` as JSON to your own
 * gateway (a few lines in front of Africa's Talking, Beem, Twilio, SES, ...).
 */
export function webhookNotifier(url: string, token: string): Notifier {
  return {
    delivers: true,
    async send(m) {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ channel: m.channel, to: m.to, text: codeText(m), code: m.code, lang: m.lang }),
        signal: AbortSignal.timeout(10_000),
      })
      if (!res.ok) throw new Error(`notify webhook answered ${res.status}`)
    },
  }
}

export function createNotifier(config: Config): Notifier {
  if (config.notify.provider === 'webhook') {
    if (!/^https:\/\//.test(config.notify.webhookUrl) && config.env === 'production') throw new Error('NOTIFY_WEBHOOK_URL must be an https URL.')
    if (!config.notify.webhookUrl) throw new Error('NOTIFY_PROVIDER=webhook needs NOTIFY_WEBHOOK_URL.')
    return webhookNotifier(config.notify.webhookUrl, config.notify.webhookToken)
  }
  return consoleNotifier(config.env !== 'production')
}
