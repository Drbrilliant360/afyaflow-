/** Preparing a photo or a voice note in the browser before it leaves the device. */

/**
 * Re-encodes a photo as a smaller JPEG, which also drops the location and camera details a phone
 * embeds. If the browser cannot do it, the original is returned unchanged.
 */
export async function shrinkPhoto(file: Blob, maxSide: number, quality = 0.82): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const g = canvas.getContext('2d')
    if (!g) return file
    g.fillStyle = '#fff'
    g.fillRect(0, 0, canvas.width, canvas.height)
    g.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const out = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality))
    return out && out.type === 'image/jpeg' && out.size > 0 ? out : file
  } catch {
    return file
  }
}

/** The bytes as base64, without a `data:` prefix. */
export async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

export const canRecord = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof OfflineAudioContext !== 'undefined'

const WAV_RATE = 16_000

/**
 * Turns whatever the browser recorded (WebM, Ogg or MP4, depending on the browser) into a
 * 16 kHz mono 16-bit WAV, the one voice format the Ask route accepts from the app. Cut at `maxSeconds`.
 */
export async function toWav(recording: Blob, maxSeconds: number): Promise<{ wav: Blob; seconds: number }> {
  const probe = new OfflineAudioContext(1, 1, WAV_RATE)
  const decoded = await probe.decodeAudioData(await recording.arrayBuffer())
  const seconds = Math.min(decoded.duration, maxSeconds)
  const frames = Math.max(1, Math.floor(seconds * WAV_RATE))
  // Rendering into a one-channel context at the target rate mixes down and resamples in one step.
  const offline = new OfflineAudioContext(1, frames, WAV_RATE)
  const source = offline.createBufferSource()
  source.buffer = decoded
  source.connect(offline.destination)
  source.start()
  const samples = (await offline.startRendering()).getChannelData(0)
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const tag = (at: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)) }
  tag(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); tag(8, 'WAVE'); tag(12, 'fmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, WAV_RATE, true); view.setUint32(28, WAV_RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  tag(36, 'data'); view.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true)
  }
  return { wav: new Blob([view.buffer], { type: 'audio/wav' }), seconds }
}
