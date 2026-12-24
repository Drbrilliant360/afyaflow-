import { matchPath } from 'react-router-dom'
import type { Bi } from './i18n'
import { recipeById, routineById } from '../data/demo'

/** Browser tab titles, so tabs, history and screen readers say which page is open. First match wins. */
const TITLES: [string, Bi | ((id: string) => Bi)][] = [
  ['/how-it-works', { en: 'How it works', sw: 'Inavyofanya kazi' }],
  ['/sign-in', { en: 'Sign in', sw: 'Ingia' }],
  ['/setup/*', { en: 'Set up your plan', sw: 'Tengeneza mpango wako' }],
  ['/today/edit', { en: 'Change today', sw: 'Badili leo' }],
  ['/today', { en: 'Today', sw: 'Leo' }],
  ['/move', { en: 'Move', sw: 'Mazoezi' }],
  ['/move/:id', (id) => routineById(id).title],
  ['/eat/list', { en: 'Shopping list', sw: 'Orodha ya manunuzi' }],
  ['/eat/kitchen', { en: 'My kitchen', sw: 'Jiko langu' }],
  ['/eat', { en: 'Eat', sw: 'Lishe' }],
  ['/eat/:id/swap/:ingredient', { en: 'Replace an ingredient', sw: 'Badilisha kiungo' }],
  ['/eat/:id', (id) => recipeById(id).title],
  ['/ask', { en: 'Ask', sw: 'Uliza' }],
  ['/progress/recap', { en: 'Monthly recap', sw: 'Muhtasari wa mwezi' }],
  ['/progress', { en: 'Progress', sw: 'Maendeleo' }],
  ['/calendar', { en: 'Calendar', sw: 'Ratiba' }],
  ['/reminders', { en: 'Reminders', sw: 'Vikumbusho' }],
  ['/recovery/review', { en: 'Request review', sw: 'Omba mapitio' }],
  ['/recovery/help', { en: 'Get help', sw: 'Pata msaada' }],
  ['/recovery', { en: 'Recovery', sw: 'Urejeshaji wa afya' }],
  ['/saved', { en: 'Saved', sw: 'Vilivyohifadhiwa' }],
  ['/settings/privacy', { en: 'Privacy and sharing', sw: 'Faragha na kushiriki' }],
  ['/settings', { en: 'Settings', sw: 'Mipangilio' }],
  ['/check-in', { en: 'Check-in', sw: 'Tathmini' }],
  ['/session/active', { en: 'Session', sw: 'Mazoezi' }],
  ['/session/finish', { en: 'Session saved', sw: 'Mazoezi yamehifadhiwa' }],
  ['/clinic/patients/:id', { en: 'Patient record' }],
  ['/clinic/programmes', { en: 'Programme editor' }],
  ['/clinic/reviews', { en: 'Reviews and appointments' }],
  ['/clinic', { en: 'Clinic overview' }],
  ['/demo', { en: 'Demo entry', sw: 'Lango la majaribio' }],
  ['/components', { en: 'Components' }],
  ['/', { en: 'Everyday health and lifestyle', sw: 'Afya na mtindo wa maisha wa kila siku' }],
]
export function pageTitle(pathname: string): Bi {
  for (const [path, title] of TITLES) {
    const m = matchPath(path, pathname)
    if (m) return typeof title === 'function' ? title((m.params as Record<string, string>).id) : title
  }
  return { en: 'Page not found', sw: 'Ukurasa haukupatikana' }
}
