import { create } from 'zustand'

/** How many page loads or first reads are in flight. The top progress bar shows while this is above zero. */
export const usePending = create<{ n: number }>(() => ({ n: 0 }))

/** Counts a promise as in flight until it settles. Returns the same result. */
export async function track<T>(p: Promise<T>): Promise<T> {
  usePending.setState((s) => ({ n: s.n + 1 }))
  try { return await p } finally { usePending.setState((s) => ({ n: s.n - 1 })) }
}
