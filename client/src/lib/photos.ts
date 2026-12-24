/**
 * Photography from Unsplash (Unsplash License). Credits: docs/photo-credits.md.
 * Images are served by Unsplash's image CDN, which resizes and picks WebP/AVIF per request.
 */
const CDN = 'https://images.unsplash.com/photo-'
const WIDTHS = [240, 480, 800, 1200, 1800]

export const PHOTOS = {
  sideReach: CDN + '1649888639789-b611bc359d9b',
  armsUp: CDN + '1758521540925-b32889a1ae68',
  kettlebell: CDN + '1603503363848-6952525df449',
  legStretch: CDN + '1593204075264-0b7994458bf3',
  beansBowl: CDN + '1615865417491-9941019fbc00',
  market: CDN + '1773858441623-4c9bb0f17dd0',
  clinicians: CDN + '1666886573553-6548db92db79',
  doctor: CDN + '1536064479547-7ee40b74b807',
  dhow: CDN + '1511684633137-6b5fc88b3dbc',
  goldenSea: CDN + '1575992042651-e35f5a391252',
  beachWalk: CDN + '1664966698469-a7b5e84cfec9',
}

const sized = (src: string, w: number, q: number) => `${src}?auto=format&fit=max&w=${w}&q=${q}`

/** Attributes for an <img>: responsive sizes normally, one small file in low-data mode. Other hosts pass through. */
export function photoAttrs(src: string, lowData: boolean, sizes: string): { src: string; srcSet?: string; sizes?: string } {
  if (!src.startsWith(CDN)) return { src }
  if (lowData) return { src: sized(src, 400, 40) }
  return { src: sized(src, 800, 70), srcSet: WIDTHS.map((w) => `${sized(src, w, 70)} ${w}w`).join(', '), sizes }
}
