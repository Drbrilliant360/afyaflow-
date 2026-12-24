import { useStore } from '../store'

/**
 * Clears everything AfyaFlow keeps in this browser (the record, Ask history,
 * recap and reminder settings) and opens the public site from a clean start.
 * Only the chosen language is kept.
 */
export function clearDeviceData() {
  useStore.getState().eraseDevice()
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith('afyaflow') && key !== 'afyaflow-v1') localStorage.removeItem(key)
  } catch { /* storage unavailable: the in-memory record is already cleared */ }
  window.location.replace('/')
}

/** Offers `data` to the browser as a JSON file download. */
export function downloadJson(filename: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
