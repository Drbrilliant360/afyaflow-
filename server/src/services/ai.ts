/**
 * The language model behind Ask. PROTOTYPE: Google Gemini on its free tier, reached through the
 * OpenAI-compatible endpoint with plain `fetch` (no SDK). Google may use free-tier prompts to
 * improve its services and have people review them, so only fictional demo data belongs here.
 *
 * This file is the whole provider boundary. Routes depend on the small `AiClient` interface, so
 * moving to a paid key, another provider or a self-hosted model means changing this module only
 * (or just `GEMINI_BASE_URL` and `GEMINI_MODEL` when the other server speaks the same API).
 * Nothing sent or received is logged: one line per upstream call with the status and token counts.
 */
import type { AiConfig } from '../config.ts'

export type AiPart =
  | { type: 'text'; text: string }
  | { type: 'image'; mime: string; data: string }
  | { type: 'audio'; format: 'wav' | 'mp3'; data: string }

export interface AiRequest { system: string; parts: AiPart[]; maxOutputTokens: number }
export interface AiResult { text: string; model: string; promptTokens: number; completionTokens: number }

export interface AiClient {
  /** One answer, asked for as a JSON object. Throws `AiError` when no model gave one. */
  complete: (req: AiRequest) => Promise<AiResult>
}

/** `rate_limited`: the provider's quota (HTTP 429). `upstream`: anything else that went wrong on the way. */
export class AiError extends Error {
  readonly reason: 'rate_limited' | 'upstream'
  readonly status: number
  constructor(reason: 'rate_limited' | 'upstream', status = 0) {
    super(reason)
    this.name = 'AiError'
    this.reason = reason
    this.status = status
  }
}

interface ChatCompletion {
  choices?: { message?: { content?: unknown } }[]
  usage?: { prompt_tokens?: number; completion_tokens?: number }
}

const toContent = (p: AiPart) =>
  p.type === 'text' ? { type: 'text', text: p.text }
    : p.type === 'image' ? { type: 'image_url', image_url: { url: `data:${p.mime};base64,${p.data}` } }
      : { type: 'input_audio', input_audio: { data: p.data, format: p.format } }

/** Returns null when no key is configured. Nothing is contacted until a route asks. `fetchFn` is for tests. */
export function createGeminiClient(ai: AiConfig | null, fetchFn: typeof fetch = fetch): AiClient | null {
  if (!ai) return null
  const log = (model: string, status: number | string, usage?: ChatCompletion['usage']) => {
    console.log(`AI call model=${model} status=${status}${usage ? ` prompt_tokens=${usage.prompt_tokens ?? 0} completion_tokens=${usage.completion_tokens ?? 0}` : ''}`)
  }
  return {
    async complete(req) {
      const deadline = Date.now() + ai.timeoutMs
      let first: AiError | null = null
      for (const model of [ai.model, ...ai.fallbackModels]) {
        const left = deadline - Date.now()
        if (left < 1000) break
        let failure: AiError
        try {
          const res = await fetchFn(`${ai.baseUrl}/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ai.apiKey}` },
            signal: AbortSignal.timeout(left),
            body: JSON.stringify({
              model,
              temperature: 0.3,
              max_tokens: req.maxOutputTokens,
              response_format: { type: 'json_object' },
              messages: [{ role: 'system', content: req.system }, { role: 'user', content: req.parts.map(toContent) }],
            }),
          })
          if (res.ok) {
            const body = (await res.json()) as ChatCompletion
            log(model, res.status, body.usage)
            const text = body.choices?.[0]?.message?.content
            return { text: typeof text === 'string' ? text : '', model, promptTokens: body.usage?.prompt_tokens ?? 0, completionTokens: body.usage?.completion_tokens ?? 0 }
          }
          await res.body?.cancel().catch(() => {})
          log(model, res.status)
          failure = new AiError(res.status === 429 ? 'rate_limited' : 'upstream', res.status)
          // A request the provider calls malformed or unauthorised will not do better on another model.
          if (res.status === 400 || res.status === 401 || res.status === 403) { first ??= failure; break }
        } catch (e) {
          log(model, e instanceof Error && e.name === 'TimeoutError' ? 'timeout' : 'network_error')
          failure = new AiError('upstream')
        }
        first ??= failure
      }
      throw first ?? new AiError('upstream')
    },
  }
}
