/** A server timestamp (UTC) as East Africa Time, in the "YYYY-MM-DDTHH:MM" shape the date helpers read. Other strings pass through. */
export function toEAT(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(iso)) return iso
  const ms = Date.parse(iso)
  return Number.isNaN(ms) ? iso : new Date(ms + 3 * 3_600_000).toISOString().slice(0, 16)
}
