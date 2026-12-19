import { useMemo, useState } from 'react'
import type { Analysis, Market, SkillStatus } from './types'
import { Markdown } from './markdown'

const STATUS: Record<SkillStatus, { label: string; pill: string; bar: string }> = {
  strong: { label: 'Shown', pill: 'bg-emerald-100 text-emerald-800', bar: 'bg-emerald-500' },
  mentioned: { label: 'Listed only', pill: 'bg-amber-100 text-amber-800', bar: 'bg-amber-400' },
  missing: { label: 'Missing', pill: 'bg-slate-100 text-slate-600', bar: 'bg-slate-300' },
}
const SEV = { high: 'bg-red-100 text-red-700', medium: 'bg-amber-100 text-amber-800', low: 'bg-slate-100 text-slate-600' }

function Placeholders({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\[[^\]]+\])/g).map((p, i) =>
        p.startsWith('[') && p.endsWith(']') ? (
          <mark key={i} className="placeholder">
            {p}
          </mark>
        ) : (
          p
        ),
      )}
    </>
  )
}

function Copy({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true)
          setTimeout(() => setDone(false), 1500)
        })
      }}
      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:border-slate-400"
    >
      {done ? 'Copied ✓' : label}
    </button>
  )
}

function Card({ title, sub, children, className = '' }: { title: string; sub?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-3xl border border-slate-200 bg-white p-6 ${className}`}>
      <h3 className="text-lg font-bold">{title}</h3>
      {sub && <p className="text-sm text-slate-500">{sub}</p>}
      <div className="mt-4">{children}</div>
    </div>
  )
}

export default function Results({ market, analysis, stage }: { market: Market | null; analysis: Analysis | null; stage: string }) {
  const statusOf = useMemo(
    () => new Map((analysis?.skills || []).map((s) => [s.name.toLowerCase(), s])),
    [analysis],
  )
  const have = useMemo(
    () => new Set((analysis?.skills || []).filter((s) => s.status !== 'missing').map((s) => s.name.toLowerCase())),
    [analysis],
  )
  const jobs = useMemo(() => {
    if (!market || !analysis) return []
    return market.jobs
      .map((j) => {
        const matched = j.skills.filter((s) => have.has(s.toLowerCase()))
        return { ...j, matched, fit: j.skills.length ? matched.length / j.skills.length : 0 }
      })
      .filter((j) => j.matched.length > 0)
      .sort((a, b) => b.fit - a.fit || b.matched.length - a.matched.length)
      .slice(0, 5)
  }, [market, analysis, have])

  const source =
    market?.source === 'job-description'
      ? 'Based on the job description you pasted'
      : market
        ? `Based on ${market.jobCount} live remote job posts for ${market.role} from Jobicy, fetched ${new Date(market.fetchedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
        : ''

  const scoreColor = !analysis ? '' : analysis.score >= 70 ? 'text-emerald-600' : analysis.score >= 45 ? 'text-amber-500' : 'text-red-500'

  return (
    <section className="mt-14 space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold">
          {analysis?.name ? `${analysis.name}, here's how your CV fits` : 'How your CV fits the market'}
        </h2>
        <p className="text-slate-500">{source || 'Reading live job posts…'}</p>
      </div>

      {analysis && (
        <div className="grid gap-4 md:grid-cols-[220px_1fr]">
          <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-6 text-center">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Market fit</p>
            <p className={`text-6xl font-black tabular-nums ${scoreColor}`}>{analysis.score}</p>
            <p className="text-sm text-slate-500">out of 100</p>
            <p className="mt-2 rounded-full bg-slate-100 px-3 py-0.5 text-xs font-semibold capitalize text-slate-600">{analysis.level} level</p>
          </div>
          <div className="rounded-3xl bg-ink p-6 text-lg leading-relaxed text-white">
            {analysis.verdict}
            <p className="mt-3 text-sm text-slate-400">
              Score = the share of skill demand in these job posts that your CV covers. Shown with evidence counts fully, listed only counts 60%.
            </p>
          </div>
        </div>
      )}

      <Card
        title="What employers are asking for"
        sub={market?.source === 'job-description' ? 'Skills from this job post' : '% of live job posts that mention each skill'}
      >
        {!market ? (
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-6 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : (
          <ul className="space-y-2.5">
            {market.skills.map((s) => {
              const st = statusOf.get(s.name.toLowerCase())
              const status = st?.status
              return (
                <li key={s.name}>
                  <div className="flex items-center gap-3">
                    <span className="w-40 shrink-0 truncate text-sm font-semibold sm:w-48">{s.name}</span>
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${status ? STATUS[status].bar : 'bg-brand'}`}
                        style={{ width: `${Math.max(4, s.pct)}%` }}
                      />
                    </div>
                    {market.source !== 'job-description' && <span className="w-10 text-right text-sm tabular-nums text-slate-500">{s.pct}%</span>}
                    <span className={`w-24 rounded-full px-2 py-0.5 text-center text-xs font-semibold ${status ? STATUS[status].pill : 'bg-slate-50 text-slate-300'}`}>
                      {status ? STATUS[status].label : stage === 'cv' ? 'checking…' : '—'}
                    </span>
                  </div>
                  {st?.evidence && status !== 'missing' && (
                    <p className="ml-0 mt-0.5 truncate text-xs text-slate-500 sm:ml-[13rem]">“{st.evidence}”</p>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {!analysis && stage === 'cv' && (
        <div className="rounded-3xl border border-dashed border-slate-300 p-6 text-center text-slate-500">
          Checking your CV against these skills and writing your improvements… this takes about 20 seconds.
        </div>
      )}

      {analysis && (
        <>
          <div className="grid gap-6 md:grid-cols-2">
            <Card title="Your strengths">
              <ul className="space-y-2">
                {analysis.strengths.map((s, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-emerald-600">✓</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title="Quick wins" sub="Skills you seem to have but don't show clearly">
              {analysis.quickWins.length ? (
                <ul className="space-y-3">
                  {analysis.quickWins.map((q, i) => (
                    <li key={i}>
                      <p className="font-semibold">{q.skill}</p>
                      <p className="text-slate-600">{q.how}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-slate-500">Nothing hidden: your CV already shows what you have.</p>
              )}
            </Card>
          </div>

          <Card title="Rewrite these lines" sub="Same facts, stronger wording. Fill the yellow blanks with your real numbers.">
            <div className="space-y-4">
              {analysis.bullets.map((b, i) => (
                <div key={i} className="grid gap-3 rounded-2xl bg-slate-50 p-4 md:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Before</p>
                    <p className="mt-1 text-slate-500 line-through decoration-slate-300">{b.original}</p>
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase tracking-wide text-brand">After</p>
                      <Copy text={b.improved} />
                    </div>
                    <p className="mt-1 font-medium">
                      <Placeholders text={b.improved} />
                    </p>
                    <p className="mt-1 text-sm text-slate-500">{b.why}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <div className={`grid gap-6 ${analysis.format.length > 0 ? 'md:grid-cols-2' : ''}`}>
            {analysis.format.length > 0 && (
            <Card title="Fix the format" sub="Things that hurt readability and applicant tracking systems">
              <ul className="space-y-3">
                {analysis.format.map((f, i) => (
                  <li key={i}>
                    <div className="flex items-start gap-2">
                      <span className={`mt-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${SEV[f.severity] || SEV.low}`}>{f.severity}</span>
                      <p className="font-semibold">{f.issue}</p>
                    </div>
                    <p className="mt-0.5 text-slate-600">{f.fix}</p>
                  </li>
                ))}
              </ul>
            </Card>
            )}
            <Card title="Learn next" sub="Missing skills worth adding, after you've actually learned them">
              <ul className="space-y-4">
                {analysis.learn.map((l, i) => (
                  <li key={i}>
                    <p className="font-semibold">
                      {i + 1}. {l.skill}
                    </p>
                    <p className="text-slate-600">{l.why}</p>
                    <p className="mt-1 rounded-xl bg-brand-soft px-3 py-2 text-sm text-indigo-900">{l.plan}</p>
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <Card title="Your improved CV" sub="Built only from what's in your CV. Check every line and fill the yellow blanks before sending.">
            <div className="mb-4 flex flex-wrap gap-2">
              <button onClick={() => window.print()} className="rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700">
                Save as PDF
              </button>
              <button
                onClick={() => {
                  const blob = new Blob([analysis.improvedCv], { type: 'text/markdown' })
                  const a = document.createElement('a')
                  a.href = URL.createObjectURL(blob)
                  a.download = 'improved-cv.md'
                  a.click()
                  URL.revokeObjectURL(a.href)
                }}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold hover:border-slate-400"
              >
                Download text
              </button>
              <Copy text={analysis.improvedCv} label="Copy all" />
            </div>
            <div id="cv-print" className="rounded-2xl border border-slate-200 p-6 sm:p-10">
              <Markdown text={analysis.improvedCv} />
            </div>
          </Card>

          {jobs.length > 0 && (
            <Card title="Jobs you could apply to now" sub="Live posts where your CV already covers the most required skills">
              <ul className="divide-y divide-slate-100">
                {jobs.map((j) => (
                  <li key={j.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-semibold">{j.title}</p>
                      <p className="text-sm text-slate-500">
                        {[j.company, j.level, j.geo, j.salary].filter(Boolean).join(' · ')}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {j.skills.map((s) => (
                          <span
                            key={s}
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              have.has(s.toLowerCase()) ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                    <a
                      href={j.url}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 rounded-xl border border-slate-200 px-3 py-2 text-center text-sm font-semibold hover:border-slate-400"
                    >
                      View on Jobicy ↗
                    </a>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </section>
  )
}
