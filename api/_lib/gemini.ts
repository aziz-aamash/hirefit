// Small Gemini REST client shared by the API functions.

// Comma-separated list: the first model is tried first, the rest are fallbacks
// used when a model is busy (503), rate-limited (429) or erroring (5xx).
export const MODELS = (process.env.GEMINI_MODEL || 'gemini-3.5-flash,gemini-3.5-flash-lite')
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean)
export const MODEL = MODELS[0]

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// Gemini API by default; set GEMINI_API_TYPE=vertex to use a Vertex AI express-mode key instead.
function endpoint(model: string) {
  return process.env.GEMINI_API_TYPE === 'vertex'
    ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent`
    : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const retryable = (status: number) => status === 429 || status >= 500

export async function generateJson<T>(opts: {
  system: string
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>
  schema: object
  temperature?: number
  budgetMs?: number
}): Promise<T> {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new ApiError(500, 'The server is missing GEMINI_API_KEY.')
  const deadline = Date.now() + (opts.budgetMs ?? 55_000)
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: [{ role: 'user', parts: opts.parts }],
    generationConfig: {
      temperature: opts.temperature ?? 0.2,
      responseMimeType: 'application/json',
      responseSchema: opts.schema,
    },
  })

  // Each model gets two tries; then we move to the next model.
  const attempts = MODELS.flatMap((m) => [m, m])
  let last = new ApiError(502, 'The AI is busy right now. Please try again in a minute.')

  for (let i = 0; i < attempts.length; i++) {
    const model = attempts[i]
    const left = deadline - Date.now()
    if (left < 4_000) break
    const started = Date.now()
    let res: Response
    try {
      res = await fetch(endpoint(model), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body,
        signal: AbortSignal.timeout(left),
      })
    } catch (e) {
      console.error('[gemini]', model, 'request failed after', Date.now() - started, 'ms', e)
      last = new ApiError(504, 'The AI took too long to answer. Please try again.')
      continue
    }
    const data: any = await res.json().catch(() => ({}))
    console.log('[gemini]', model, res.status, Date.now() - started, 'ms')

    if (!res.ok) {
      console.error('[gemini] error', JSON.stringify(data).slice(0, 300))
      last = new ApiError(res.status === 429 ? 429 : 502, data?.error?.message || `AI request failed (${res.status})`)
      if (!retryable(res.status)) throw last
      // Short pause before retrying the same model; none when switching models.
      if (attempts[i + 1] === model) await sleep(1_200)
      continue
    }

    const text = (data?.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || '').join('')
    try {
      return JSON.parse(text) as T
    } catch {
      last = new ApiError(502, 'Could not read the AI response. Please try again.')
    }
  }

  if (last.status !== 504 && last.status !== 400) {
    last = new ApiError(last.status, 'The AI is busy right now. Please try again in a minute.')
  }
  throw last
}
