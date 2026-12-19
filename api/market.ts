import type { VercelRequest, VercelResponse } from '@vercel/node'
import { ApiError } from './_lib/gemini.js'
import { getMarket } from './_lib/market.js'

export const config = { maxDuration: 60 }

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' })
  try {
    return res.status(200).json(await getMarket(req.body || {}))
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 500
    return res.status(status).json({ error: e instanceof Error ? e.message : 'Something went wrong' })
  }
}
