import { useRef, useState } from 'react'
import type { Analysis, Market } from './types'
import { SAMPLE_CV } from './sample'
import Results from './Results'

const ROLES = [
  { id: 'frontend', label: 'Frontend Developer' },
  { id: 'fullstack', label: 'Full-Stack Developer' },
  { id: 'backend', label: 'Backend Developer' },
  { id: 'mobile', label: 'Mobile Developer' },
  { id: 'data', label: 'Data Analyst' },
  { id: 'design', label: 'UI/UX Designer' },
  { id: 'marketing', label: 'Digital Marketer' },
  { id: 'support', label: 'Customer Support' },
]

type Cv = { kind: 'pdf'; name: string; data: string } | { kind: 'text'; name: string; text: string }

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.')
  return data as T
}

const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1])
    r.onerror = () => reject(new Error('Could not read that file.'))
    r.readAsDataURL(file)
  })

export function Logo() {
  return (
    <div className="flex items-center gap-2">
      <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand shadow-sm">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="white" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3.2" fill="white" stroke="none" />
          <path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3" />
        </svg>
      </div>
      <span className="text-lg font-extrabold tracking-tight">HireFit</span>
    </div>
  )
}

export default function App() {
  const [cv, setCv] = useState<Cv | null>(null)
  const [pasteMode, setPasteMode] = useState(false)
  const [pasted, setPasted] = useState('')
  const [role, setRole] = useState('frontend')
  const [customRole, setCustomRole] = useState('')
  const [tailor, setTailor] = useState(false)
  const [jd, setJd] = useState('')
  const [stage, setStage] = useState<'idle' | 'market' | 'cv'>('idle')
  const [market, setMarket] = useState<Market | null>(null)
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)

  async function onFile(file?: File | null) {
    if (!file) return
    setError(null)
    if (file.type !== 'application/pdf') return setError('Please upload your CV as a PDF, or paste the text instead.')
    if (file.size > 4 * 1024 * 1024) return setError('That PDF is over 4 MB. Please export a smaller one.')
    setCv({ kind: 'pdf', name: file.name, data: await toBase64(file) })
  }

  const currentCv: Cv | null = pasteMode ? (pasted.trim().length > 0 ? { kind: 'text', name: 'Pasted CV', text: pasted } : null) : cv
  const roleOk = tailor ? jd.trim().length >= 200 : role !== 'other' || customRole.trim().length >= 3
  const ready = Boolean(currentCv) && roleOk && stage === 'idle'

  async function run(cvToUse: Cv) {
    setError(null)
    setAnalysis(null)
    setMarket(null)
    setStage('market')
    setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth' }), 60)
    try {
      const m = await post<Market>('/api/market', {
        role: tailor || role === 'other' ? undefined : role,
        customRole: role === 'other' ? customRole : ROLES.find((r) => r.id === role)?.label,
        jobDescription: tailor ? jd : undefined,
      })
      setMarket(m)
      setStage('cv')
      const a = await post<Analysis>('/api/analyze', {
        pdf: cvToUse.kind === 'pdf' ? cvToUse.data : undefined,
        text: cvToUse.kind === 'text' ? cvToUse.text : undefined,
        role: m.role,
        skills: m.skills,
        source: m.source,
      })
      setAnalysis(a)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
    } finally {
      setStage('idle')
    }
  }

  function trySample() {
    setPasteMode(true)
    setPasted(SAMPLE_CV)
    setTailor(false)
    setRole('frontend')
    run({ kind: 'text', name: 'Sample CV', text: SAMPLE_CV })
  }

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <span className="hidden text-sm text-slate-500 sm:block">Your CV vs the jobs hiring right now</span>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20">
        <section className="grid items-start gap-10 pt-4 md:grid-cols-[1fr_1.05fr] md:pt-10">
          <div>
            <p className="mb-3 inline-block rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
              Live data from real remote job posts
            </p>
            <h1 className="text-4xl font-extrabold leading-tight tracking-tight md:text-5xl">
              Is your CV ready for the jobs that are <span className="text-brand">hiring right now?</span>
            </h1>
            <p className="mt-4 text-lg text-slate-600">
              HireFit reads live remote job posts for your role, finds the skills employers actually ask for, and checks your CV against
              them. Then it rewrites your CV to show what you really have, without inventing anything.
            </p>
            <ul className="mt-6 space-y-2 text-slate-700">
              <li>✓ Market-fit score based on real job posts, not guesses</li>
              <li>✓ Your weak bullet points rewritten, with blanks for numbers only you know</li>
              <li>✓ A short learning plan for the skills you're missing</li>
              <li>✓ An improved CV you can download, plus jobs you can apply to today</li>
            </ul>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="font-bold">1. Your CV</p>
              <button onClick={() => setPasteMode(!pasteMode)} className="text-sm font-medium text-brand underline">
                {pasteMode ? 'Upload a PDF instead' : 'Paste text instead'}
              </button>
            </div>
            {pasteMode ? (
              <textarea
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                placeholder="Paste your full CV text here"
                className="mt-3 h-40 w-full rounded-2xl border border-slate-200 p-3 text-sm outline-none focus:border-brand"
              />
            ) : (
              <div
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragging(false)
                  onFile(e.dataTransfer.files?.[0])
                }}
                className={`mt-3 flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-4 text-center transition ${
                  dragging ? 'border-brand bg-brand-soft' : 'border-slate-300 bg-slate-50 hover:bg-slate-100'
                }`}
              >
                {cv?.kind === 'pdf' ? (
                  <p className="font-semibold">📄 {cv.name}</p>
                ) : (
                  <>
                    <p className="font-semibold">Drop your CV here or click to upload</p>
                    <p className="text-sm text-slate-500">PDF, up to 4 MB</p>
                  </>
                )}
                <input ref={fileRef} type="file" accept="application/pdf" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
              </div>
            )}

            <div className="mt-5 flex items-center justify-between">
              <p className="font-bold">2. Target</p>
              <button onClick={() => setTailor(!tailor)} className="text-sm font-medium text-brand underline">
                {tailor ? 'Pick a role instead' : 'Tailor to one job post'}
              </button>
            </div>
            {tailor ? (
              <textarea
                value={jd}
                onChange={(e) => setJd(e.target.value)}
                placeholder="Paste the full job description"
                className="mt-3 h-32 w-full rounded-2xl border border-slate-200 p-3 text-sm outline-none focus:border-brand"
              />
            ) : (
              <>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[...ROLES, { id: 'other', label: 'Other…' }].map((r) => (
                    <button
                      key={r.id}
                      onClick={() => setRole(r.id)}
                      className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition ${
                        role === r.id ? 'border-brand bg-brand text-white' : 'border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                {role === 'other' && (
                  <input
                    value={customRole}
                    onChange={(e) => setCustomRole(e.target.value)}
                    placeholder="e.g. DevOps, Copywriter, QA"
                    className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand"
                  />
                )}
              </>
            )}

            <button
              onClick={() => currentCv && run(currentCv)}
              disabled={!ready}
              className="mt-5 w-full rounded-2xl bg-brand px-5 py-4 text-lg font-extrabold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {stage === 'market' ? 'Reading live job posts…' : stage === 'cv' ? 'Checking your CV…' : 'Analyze my CV →'}
            </button>
            {error && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <div className="mt-4 flex items-center justify-between text-sm">
              <button onClick={trySample} disabled={stage !== 'idle'} className="font-semibold text-mint underline disabled:opacity-50">
                No CV handy? Try a sample
              </button>
              <span className="text-slate-400">Nothing is stored</span>
            </div>
          </div>
        </section>

        <div ref={resultsRef} className="scroll-mt-6">
          {(market || stage !== 'idle') && <Results market={market} analysis={analysis} stage={stage} />}
        </div>

        <section className="mt-20 grid gap-4 md:grid-cols-2">
          <h2 className="text-2xl font-extrabold md:col-span-2">How it works &amp; responsible AI</h2>
          {[
            [
              '1. Real market data',
              'HireFit pulls up to 40 live remote job posts for your role from Jobicy\'s public job board. Gemini lists the skills they ask for, and HireFit counts how many posts mention each one with plain text matching, so the percentages are real counts, not AI guesses.',
            ],
            [
              '2. Evidence, not keywords',
              'A skill only counts as "shown" if your CV proves you used it, and HireFit quotes the exact line as evidence. Listing a skill without proof counts less. Your score is the share of market demand your CV covers.',
            ],
            [
              '3. No invented experience',
              'Rewrites only use facts already in your CV. Where a number would help, you get a [placeholder] to fill in with the true value. Missing skills go into a learning plan, never onto your CV.',
            ],
            [
              'Privacy',
              'There is no database and nothing is saved. Your CV is sent to Google Gemini only to analyse it. HireFit never judges age, gender, religion, nationality or photos.',
            ],
          ].map(([title, text]) => (
            <div key={title} className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-bold">{title}</h3>
              <p className="mt-1 text-slate-600">{text}</p>
            </div>
          ))}
          <p className="text-sm text-slate-500 md:col-span-2">
            Limits: job data comes from one public board and changes daily; AI can misread unusual CV layouts. Treat HireFit as a second opinion,
            not a guarantee of interviews.
          </p>
        </section>
      </main>

      <footer className="border-t border-slate-200 py-8 text-center text-sm text-slate-500">
        Live remote job data from{' '}
        <a href="https://jobicy.com" target="_blank" rel="noreferrer" className="font-semibold underline">
          Jobicy
        </a>
        . Built by Aamash Aziz for SLAY HACKS 2026.
      </footer>
    </div>
  )
}
