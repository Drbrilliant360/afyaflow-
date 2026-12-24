/**
 * Motion primitives. Everything here is for public pages and occasional moments; tabs, chips and
 * main navigation stay instant. Curves and reduced-motion rules live in index.css.
 */
import { addTransitionType, startTransition, useLayoutEffect, useRef, ViewTransition, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

export const motionReduced = () =>
  document.documentElement.dataset.reducedMotion === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches

/** Sets the start delay of a `.rise`, `.settle` or `Reveal` element. */
export const delay = (ms: number) => ({ '--delay': `${ms}ms` }) as CSSProperties

/**
 * Fades content up once, the first time it scrolls into view. Public pages only.
 * Content already on screen (or above it) is never hidden, so nothing depends on the observer to be readable.
 */
export function Reveal({ children, className, after = 0 }: { children: ReactNode; className?: string; after?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || motionReduced() || el.getBoundingClientRect().top < innerHeight) return
    el.dataset.reveal = 'out'
    const io = new IntersectionObserver(([e]) => {
      // Also show it when a jump link lands past it.
      if (e.isIntersecting || e.boundingClientRect.top < 0) { el.dataset.reveal = 'in'; io.disconnect() }
    }, { rootMargin: '0px 0px -12% 0px' })
    io.observe(el)
    return () => { io.disconnect(); delete el.dataset.reveal }
  }, [])
  return <div ref={ref} className={className} style={after ? delay(after) : undefined}>{children}</div>
}

/**
 * A photo that grows from its thumbnail into the detail page. `name` must be unique on each page.
 * Only links made with `useOpenPhoto` play it: moving around by menu, or going back, stays instant.
 */
export const SharedPhoto = ({ name, children }: { name: string; children: ReactNode }) => (
  <ViewTransition name={`photo-${name}`} default="none" share={{ default: 'none', 'open-photo': 'photo-morph' }}>{children}</ViewTransition>
)
/** Link props that open a detail page and mark that one navigation: `<Link {...openPhoto('/move/x')}>`. */
export function useOpenPhoto() {
  const nav = useNavigate()
  return (to: string) => ({
    to,
    onClick: (e: MouseEvent) => {
      // Leave new-tab and new-window clicks to the browser.
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      startTransition(() => { addTransitionType('open-photo'); nav(to) })
    },
  })
}
