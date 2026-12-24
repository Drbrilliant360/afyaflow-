/**
 * In-memory sliding-window limiter. One process only: behind several instances
 * each keeps its own counts, so put a shared store or an edge limiter in front.
 */
import type { RateRule } from '../config.ts'

export class RateLimiter {
  private readonly hits = new Map<string, number[]>()
  private readonly rule: RateRule
  private readonly now: () => number
  constructor(rule: RateRule, now: () => number = Date.now) {
    this.rule = rule
    this.now = now
  }

  /** Records one hit. `ok` is false when the key is over its limit. */
  take(key: string): { ok: boolean; retryAfterSeconds: number } {
    const t = this.now()
    const from = t - this.rule.windowMs
    const list = (this.hits.get(key) ?? []).filter((x) => x > from)
    if (list.length >= this.rule.max) {
      this.hits.set(key, list)
      return { ok: false, retryAfterSeconds: (list[0] + this.rule.windowMs - t) / 1000 }
    }
    list.push(t)
    this.hits.set(key, list)
    if (this.hits.size > 10_000) this.prune(from)
    return { ok: true, retryAfterSeconds: 0 }
  }

  private prune(from: number) {
    for (const [k, list] of this.hits) if (!list.some((x) => x > from)) this.hits.delete(k)
  }
}
