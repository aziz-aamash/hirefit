import { ApiError, generateJson } from './gemini.js'
import type { MarketSkill } from './market.js'

const SYSTEM = `You are HireFit, a careful CV reviewer. You compare one person's CV with what real job posts ask for, and help them present their REAL experience better.

Hard rules (these matter more than anything else):
- Never invent experience, employers, dates, degrees, numbers, tools or achievements. Every improved bullet and the improved CV may only use facts that are in the CV.
- If a stronger bullet needs a number the CV does not give, write a placeholder in square brackets, e.g. "[number of users]", so the person fills in the true value. Never guess the number.
- A skill counts as "strong" only if the CV shows it being used in a job or project. "mentioned" means it is only listed (e.g. in a skills section). "missing" means the CV has no sign of it.
- For "evidence", quote the exact short phrase from the CV that proves it (max 15 words), or null.
- Do not judge or mention age, gender, religion, nationality, photo, marital status or other personal traits.
- Be honest and specific. Praise only what is actually good. Write in plain, simple English.`

const SCHEMA = {
  type: 'object',
  properties: {
    isCv: { type: 'boolean', description: 'false if the document is not a CV/resume' },
    name: { type: 'string', nullable: true, description: 'First name only, for a friendly greeting' },
    level: { type: 'string', enum: ['student', 'junior', 'mid', 'senior'] },
    verdict: { type: 'string', description: '2-3 sentence honest summary of how well this CV fits the target role today' },
    skills: {
      type: 'array',
      description: 'One entry for EVERY market skill given, in the same order',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          status: { type: 'string', enum: ['strong', 'mentioned', 'missing'] },
          evidence: { type: 'string', nullable: true },
        },
        required: ['name', 'status'],
      },
    },
    strengths: { type: 'array', items: { type: 'string' }, description: '3-5 specific strengths with reference to the CV' },
    quickWins: {
      type: 'array',
      description: 'Skills the person seems to have used but did not make visible, with how to show them. Only when the CV supports it.',
      items: {
        type: 'object',
        properties: { skill: { type: 'string' }, how: { type: 'string' } },
        required: ['skill', 'how'],
      },
    },
    learn: {
      type: 'array',
      description: 'Up to 4 missing in-demand skills worth learning next, most valuable first',
      items: {
        type: 'object',
        properties: {
          skill: { type: 'string' },
          why: { type: 'string' },
          plan: { type: 'string', description: 'A concrete 1-2 week plan ending in a small project they can add to the CV once done' },
        },
        required: ['skill', 'why', 'plan'],
      },
    },
    bullets: {
      type: 'array',
      description: 'The 4-6 weakest bullet points or sentences from the CV, rewritten',
      items: {
        type: 'object',
        properties: {
          original: { type: 'string', description: 'Exact text from the CV' },
          improved: { type: 'string', description: 'Stronger version using only facts from the CV; placeholders in [brackets] for missing numbers' },
          why: { type: 'string' },
        },
        required: ['original', 'improved', 'why'],
      },
    },
    format: {
      type: 'array',
      description: 'Problems that hurt readability or applicant tracking systems (ATS): missing sections, dates, links, length, tables/columns, vague titles, typos',
      items: {
        type: 'object',
        properties: {
          issue: { type: 'string' },
          fix: { type: 'string' },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
        required: ['issue', 'fix', 'severity'],
      },
    },
    improvedCv: {
      type: 'string',
      description:
        'The full CV rewritten in clean Markdown for the target role: same facts, same contact details, stronger wording, in-demand skills the person really has made visible, a short professional summary at the top. No invented content.',
    },
  },
  required: ['isCv', 'level', 'verdict', 'skills', 'strengths', 'quickWins', 'learn', 'bullets', 'format', 'improvedCv'],
}

export interface Analysis {
  isCv: boolean
  name?: string | null
  level: string
  verdict: string
  skills: { name: string; status: 'strong' | 'mentioned' | 'missing'; evidence?: string | null }[]
  strengths: string[]
  quickWins: { skill: string; how: string }[]
  learn: { skill: string; why: string; plan: string }[]
  bullets: { original: string; improved: string; why: string }[]
  format: { issue: string; fix: string; severity: string }[]
  improvedCv: string
}

export async function analyzeCv(input: {
  pdf?: string
  text?: string
  role?: string
  skills?: MarketSkill[]
  source?: string
}) {
  const skills = (input.skills || []).slice(0, 20)
  if (!skills.length) throw new ApiError(400, 'Load the job market first.')
  const role = (input.role || 'the target role').slice(0, 60)

  let cvPart: { text: string } | { inlineData: { mimeType: string; data: string } }
  if (input.pdf) {
    if (input.pdf.length > 5_500_000) throw new ApiError(413, 'That PDF is too large. Please use a file under 4 MB.')
    cvPart = { inlineData: { mimeType: 'application/pdf', data: input.pdf } }
  } else {
    const text = (input.text || '').trim()
    if (text.length < 300) throw new ApiError(400, 'Please upload your CV as a PDF or paste the full text.')
    cvPart = { text: `CV:\n${text.slice(0, 20000)}` }
  }

  const marketTable = skills
    .map((s, i) => `${i + 1}. ${s.name} (also written: ${s.aliases.join(', ') || '-'}) — in ${s.pct}% of posts`)
    .join('\n')
  const where =
    input.source === 'job-description'
      ? 'These skills come from the one job description the person pasted.'
      : `These skills come from live remote job posts for "${role}", with the share of posts that mention each.`

  const result = await generateJson<Analysis>({
    system: SYSTEM,
    parts: [
      cvPart,
      {
        text: `Target role: ${role}\n${where}\n\nMARKET SKILLS:\n${marketTable}\n\nReview the CV against these skills and return the JSON.`,
      },
    ],
    schema: SCHEMA,
    temperature: 0.25,
    budgetMs: 56_000,
    attemptMs: 30_000,
  })
  if (!result.isCv) throw new ApiError(422, "That file doesn't look like a CV. Please upload your CV or resume.")

  // Score = share of market demand the CV covers. Strong evidence counts fully, a bare mention counts 60%.
  const weight = { strong: 1, mentioned: 0.6, missing: 0 } as const
  const statusOf = new Map(result.skills.map((s) => [s.name.toLowerCase(), s.status]))
  let got = 0
  let total = 0
  for (const s of skills) {
    const st = statusOf.get(s.name.toLowerCase()) || 'missing'
    got += s.count * weight[st]
    total += s.count
  }
  return { ...result, score: Math.round((got / Math.max(1, total)) * 100) }
}
