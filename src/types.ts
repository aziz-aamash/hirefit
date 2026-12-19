export interface MarketSkill {
  name: string
  aliases: string[]
  count: number
  pct: number
}

export interface MarketJob {
  id: string
  title: string
  company: string
  url: string
  level?: string
  geo?: string
  salary?: string
  skills: string[]
}

export interface Market {
  role: string
  source: 'jobicy' | 'job-description'
  jobCount: number
  fetchedAt: string
  skills: MarketSkill[]
  jobs: MarketJob[]
}

export type SkillStatus = 'strong' | 'mentioned' | 'missing'

export interface Analysis {
  name?: string | null
  level: string
  verdict: string
  score: number
  skills: { name: string; status: SkillStatus; evidence?: string | null }[]
  strengths: string[]
  quickWins: { skill: string; how: string }[]
  learn: { skill: string; why: string; plan: string }[]
  bullets: { original: string; improved: string; why: string }[]
  format: { issue: string; fix: string; severity: 'high' | 'medium' | 'low' }[]
  improvedCv: string
}
