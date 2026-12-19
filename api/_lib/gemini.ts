// Small Gemini REST client shared by the API functions.

export const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash'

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

export async function generateJson<T>(opts: {
  system: string
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>
  schema: object
  temperature?: number
}): Promise<T> {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new ApiError(500, 'The server is missing GEMINI_API_KEY.')
  const started = Date.now()
  let res: Response
  try {
    res = await fetch(endpoint(MODEL), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: [{ role: 'user', parts: opts.parts }],
        generationConfig: {
          temperature: opts.temperature ?? 0.2,
          responseMimeType: 'application/json',
          responseSchema: opts.schema,
        },
      }),
      signal: AbortSignal.timeout(55_000),
    })
  } catch (e) {
    console.error('[gemini] request failed after', Date.now() - started, 'ms', e)
    throw new ApiError(504, 'The AI took too long to answer. Please try again.')
  }
  const data: any = await res.json().catch(() => ({}))
  console.log('[gemini]', MODEL, res.status, Date.now() - started, 'ms')
  if (!res.ok) {
    console.error('[gemini] error', JSON.stringify(data).slice(0, 500))
    throw new ApiError(res.status === 429 ? 429 : 502, data?.error?.message || `AI request failed (${res.status})`)
  }
  const text = (data?.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || '').join('')
  try {
    return JSON.parse(text) as T
  } catch {
    throw new ApiError(502, 'Could not read the AI response. Please try again.')
  }
}
