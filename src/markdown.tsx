import type { ReactNode } from 'react'

// A small, safe Markdown renderer (no raw HTML) for the AI-written CV.
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /(\*\*[^*]+\*\*|(?<![*\w])\*[^*\s][^*]*\*(?!\*)|\[[^\]]+\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+)\)|\[[^\]]+\])/g
  let last = 0
  let m: RegExpExecArray | null
  let i = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const tok = m[0]
    if (tok.startsWith('**')) out.push(<strong key={`${key}-${i++}`}>{tok.slice(2, -2)}</strong>)
    else if (tok.startsWith('*')) out.push(<em key={`${key}-${i++}`} className="text-slate-500">{tok.slice(1, -1)}</em>)
    else if (m[2]) {
      const label = tok.slice(1, tok.indexOf(']'))
      out.push(
        <a key={`${key}-${i++}`} href={m[2]} target="_blank" rel="noreferrer" className="underline">
          {label}
        </a>,
      )
    } else out.push(<mark key={`${key}-${i++}`} className="placeholder">{tok}</mark>)
    last = m.index + tok.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let list: ReactNode[] = []
  const flush = (k: number) => {
    if (list.length) blocks.push(<ul key={`ul-${k}`}>{list}</ul>)
    list = []
  }
  text.split('\n').forEach((raw, k) => {
    const line = raw.trimEnd()
    const t = line.trim()
    if (/^[-*•]\s+/.test(t)) {
      list.push(<li key={k}>{inline(t.replace(/^[-*•]\s+/, ''), `li${k}`)}</li>)
      return
    }
    flush(k)
    if (!t) return
    if (/^---+$/.test(t)) blocks.push(<hr key={k} />)
    else if (t.startsWith('### ')) blocks.push(<h3 key={k}>{inline(t.slice(4), `h${k}`)}</h3>)
    else if (t.startsWith('## ')) blocks.push(<h2 key={k}>{inline(t.slice(3), `h${k}`)}</h2>)
    else if (t.startsWith('# ')) blocks.push(<h1 key={k}>{inline(t.slice(2), `h${k}`)}</h1>)
    else blocks.push(<p key={k}>{inline(t, `p${k}`)}</p>)
  })
  flush(-1)
  return <div className="cv-doc">{blocks}</div>
}
