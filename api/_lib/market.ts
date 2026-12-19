// Live job-market data from Jobicy's public remote jobs API (https://jobicy.com).
// Jobicy asks API users to credit them and link to the original job posts, and to call the API only a few times a day,
// so results are cached per role.

import { ApiError, generateJson } from './gemini.js'

export const ROLES: Record<string, { label: string; tags: string[]; title: RegExp; exclude?: RegExp }> = {
  frontend: { label: 'Frontend Developer', tags: ['frontend', 'react', 'javascript'], title: /front.?end|full.?stack|\bui\b|web|react|javascript|typescript|product engineer/i, exclude: DEV_EXCLUDE() },
  fullstack: { label: 'Full-Stack Developer', tags: ['full stack', 'fullstack', 'node'], title: /full.?stack|software (engineer|developer)|web developer|product engineer|programmer/i, exclude: DEV_EXCLUDE() },
  backend: { label: 'Backend Developer', tags: ['backend', 'python', 'node'], title: /back.?end|full.?stack|software (engineer|developer)|platform|\bapi\b|python|golang|java\b|node/i, exclude: DEV_EXCLUDE() },
  mobile: { label: 'Mobile Developer', tags: ['react native', 'flutter', 'ios'], title: /mobile|\bios\b|android|flutter|react native|swift|kotlin/i, exclude: DEV_EXCLUDE() },
  data: { label: 'Data Analyst', tags: ['data analyst', 'sql', 'analytics'], title: /data|analyst|analytics|\bbi\b|insight/i },
  design: { label: 'UI/UX Designer', tags: ['product designer', 'ux', 'figma'], title: /design|\bux\b|\bui\b/i },
  marketing: { label: 'Digital Marketer', tags: ['digital marketing', 'seo', 'marketing'], title: /marketing|seo|growth|content|social|ppc|campaign|brand/i },
  support: { label: 'Customer Support', tags: ['customer support', 'support'], title: /support|customer|success|service|help/i },
}

// Developer roles: drop management, sales and recruiting posts that only mention the tech stack.
function DEV_EXCLUDE() {
  return /\b(manager|director|head of|vp|sales|account executive|recruit|marketing|designer|qa|test|devops|sre|data scientist|analyst)\b/i
}

export interface Job {
  id: string
  title: string
  company: string
  url: string
  level?: string
  geo?: string
  salary?: string
  text: string
}

export interface MarketSkill {
  name: string
  aliases: string[]
  count: number
  pct: number
}

export interface Market {
  role: string
  source: 'jobicy' | 'job-description'
  jobCount: number
  fetchedAt: string
  skills: MarketSkill[]
  jobs: (Omit<Job, 'text'> & { skills: string[] })[]
}

const cache = new Map<string, { at: number; market: Market }>()
const TTL = 6 * 60 * 60 * 1000

const stripHtml = (html: string) =>
  html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|li|h\d|div)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&[a-z]+;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()

async function jobicy(tag: string): Promise<Job[]> {
  const url = `https://jobicy.com/api/v2/remote-jobs?count=50&tag=${encodeURIComponent(tag)}`
  const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12_000) }).catch(() => null)
  if (!res || !res.ok) return []
  const data: any = await res.json().catch(() => ({}))
  return (data.jobs || []).map((j: any) => {
    const min = j.annualSalaryMin ?? j.salaryMin
    const max = j.annualSalaryMax ?? j.salaryMax
    const cur = j.salaryCurrency || ''
    return {
      id: String(j.id),
      title: String(j.jobTitle || '').trim(),
      company: String(j.companyName || '').trim(),
      url: String(j.url || ''),
      level: j.jobLevel || undefined,
      geo: j.jobGeo || undefined,
      salary: min && max ? `${cur} ${Number(min).toLocaleString('en-US')}–${Number(max).toLocaleString('en-US')}`.trim() : undefined,
      text: stripHtml(`${j.jobTitle}\n${j.jobExcerpt || ''}\n${j.jobDescription || ''}`).slice(0, 6000),
    } as Job
  })
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// A skill counts for a job if its name or any alias appears as a whole word.
export function mentionRegex(names: string[]) {
  const parts = names
    .map((n) => n.trim())
    .filter((n) => n.length >= 1)
    .map((n) => `(?<![A-Za-z0-9])${escapeRe(n)}(?![A-Za-z0-9])`)
  return new RegExp(parts.join('|'), 'i')
}

const SKILLS_SCHEMA = {
  type: 'object',
  properties: {
    skills: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Canonical skill name, e.g. "React", "TypeScript", "REST APIs"' },
          aliases: {
            type: 'array',
            items: { type: 'string' },
            description: 'Other ways job posts write it, e.g. ["ReactJS", "React.js"] or ["RESTful", "REST API"]',
          },
        },
        required: ['name', 'aliases'],
      },
    },
  },
  required: ['skills'],
}

async function extractSkills(texts: string[], role: string) {
  const joined = texts.map((t, i) => `--- JOB ${i + 1} ---\n${t.slice(0, 1800)}`).join('\n')
  const out = await generateJson<{ skills: { name: string; aliases: string[] }[] }>({
    system:
      'You extract the concrete skills that employers ask for in job posts. Return 20 to 30 skills: technologies, tools, languages, frameworks, methods and a few specific professional skills (e.g. "Stakeholder communication"). Skip vague filler like "passion" or "team player". Merge duplicates. Aliases must be other names for exactly the same skill: abbreviations and spellings only (e.g. "APM" for Application Performance Monitoring, "Postgres" for PostgreSQL, "K8s" for Kubernetes). Never use a broader or related everyday word as an alias (not "Monitoring", "Debugging", "Collaboration", "Testing", "Cloud").',
    parts: [{ text: `Target role: ${role}\n\n${joined}` }],
    schema: SKILLS_SCHEMA,
    temperature: 0.1,
    budgetMs: 45_000,
    attemptMs: 15_000,
    // A simple extraction task: the fast model first.
    models: ['gemini-3.5-flash-lite', 'gemini-3.5-flash'],
  })
  return out.skills || []
}

// Everyday words that are too broad to count as a mention of a specific skill.
const GENERIC = new Set(
  'monitoring debugging observability collaboration communication teamwork testing design development cloud security data analytics analysis documentation leadership management api apis web frontend backend database databases devops automation integration performance scalability architecture coding programming engineering software problem solving problem-solving'.split(' '),
)
const cleanAliases = (name: string, aliases: string[] = []) =>
  aliases.filter((a) => {
    const v = a.trim().toLowerCase()
    return v.length > 1 && v !== name.toLowerCase() && !GENERIC.has(v)
  })

function countSkills(skills: { name: string; aliases: string[] }[], texts: string[]): MarketSkill[] {
  const seen = new Set<string>()
  return skills
    .filter((s) => {
      const k = s.name.toLowerCase()
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    .map((s) => {
      const aliases = cleanAliases(s.name, s.aliases)
      const re = mentionRegex([s.name, ...aliases])
      const count = texts.filter((t) => re.test(t)).length
      return { name: s.name, aliases, count, pct: Math.round((count / Math.max(1, texts.length)) * 100) }
    })
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count)
}

export async function getMarket(input: { role?: string; customRole?: string; jobDescription?: string }): Promise<Market> {
  const jd = (input.jobDescription || '').trim()
  const preset = input.role && ROLES[input.role]
  const roleLabel = preset ? preset.label : (input.customRole || '').trim().slice(0, 50)
  if (!jd && !roleLabel) throw new ApiError(400, 'Pick a target role or paste a job description.')

  // Tailor to one specific job: the skills come only from that description.
  if (jd) {
    if (jd.length < 200) throw new ApiError(400, 'That job description is too short. Paste the full posting.')
    const text = jd.slice(0, 12000)
    const skills = await extractSkills([text], roleLabel || 'the role in this job post')
    return {
      role: roleLabel || 'This job',
      source: 'job-description',
      jobCount: 1,
      fetchedAt: new Date().toISOString(),
      skills: countSkills(skills, [text]).slice(0, 18),
      jobs: [],
    }
  }

  const key = (preset ? input.role! : roleLabel).toLowerCase()
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return hit.market

  const tags = preset ? preset.tags : [roleLabel]
  const byId = new Map<string, Job>()
  for (const tag of tags) {
    for (const j of await jobicy(tag)) if (!byId.has(j.id)) byId.set(j.id, j)
    if (byId.size >= 30) break
  }
  let pool = [...byId.values()]
  // Keep posts whose title actually fits the role, as long as enough remain.
  if (preset) {
    const fit = pool.filter((j) => preset.title.test(j.title) && !(preset.exclude && preset.exclude.test(j.title)))
    if (fit.length >= 5) pool = fit
  }
  const jobs = pool.slice(0, 40)
  if (jobs.length < 5)
    throw new ApiError(404, `Only ${jobs.length} live remote job posts matched "${roleLabel}". Try a broader role, or paste a job description instead.`)

  const texts = jobs.map((j) => j.text)
  const skills = countSkills(await extractSkills(texts.slice(0, 25), roleLabel), texts)
    .filter((s) => s.pct >= 8)
    .slice(0, 18)

  const skillRes = skills.map((s) => ({ name: s.name, re: mentionRegex([s.name, ...s.aliases]) }))
  const market: Market = {
    role: roleLabel,
    source: 'jobicy',
    jobCount: jobs.length,
    fetchedAt: new Date().toISOString(),
    skills,
    // Each job keeps the list of market skills it mentions, so the app can rank jobs against a CV.
    jobs: jobs.map(({ text, ...rest }) => ({ ...rest, skills: skillRes.filter((s) => s.re.test(text)).map((s) => s.name) })),
  }
  cache.set(key, { at: Date.now(), market })
  return market
}
