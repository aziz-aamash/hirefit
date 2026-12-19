# HireFit: your CV vs the jobs hiring right now

Most CV checkers guess what employers want. **HireFit** reads live remote job posts for your target role, counts which skills they actually ask for, and checks your CV against that real demand.

- **Market-fit score** based on real job posts: the share of skill demand your CV covers
- **Evidence, not keywords:** a skill only counts as "shown" if your CV proves you used it, with the exact line quoted
- **Bullet rewrites** that keep your real facts, with `[placeholders]` for numbers only you know
- **Format and ATS checks**
- **A learning plan** for the most in-demand skills you're missing
- **An improved CV** you can save as PDF, built only from what's in your CV
- **Jobs you could apply to now**, ranked by how much of each post your CV already covers
- **Tailor to one job:** paste a job description instead of picking a role

## How it works

1. `/api/market` fetches up to 40 live remote job posts for the role from [Jobicy](https://jobicy.com)'s public API (cached for 6 hours, as Jobicy asks for a few calls a day).
2. Gemini extracts the skills the posts ask for, with common spellings. HireFit then counts how many posts mention each skill with plain text matching, so the percentages are real counts, not model output.
3. `/api/analyze` sends the CV (PDF or text) and the skill table to Gemini with a strict JSON schema. The model marks each skill as shown / listed / missing with a quoted line as evidence, rewrites weak bullets, flags format issues, plans what to learn and writes an improved CV.
4. The score is computed in code: demand-weighted coverage, where shown counts fully and listed-only counts 60%.

## Responsible AI

- The prompt forbids inventing experience, numbers, employers, dates or skills. Missing numbers become `[placeholders]`; missing skills go into a learning plan, never onto the CV.
- HireFit never judges age, gender, religion, nationality or photos.
- No database. Nothing is stored. CVs are sent to Google Gemini only for analysis.
- Job data is credited to Jobicy, and every job links to its original post.

## Stack

React 19 · TypeScript · Vite · Tailwind CSS · Vercel serverless functions · Gemini API · Jobicy API

## Run locally

```bash
npm install
cp .env.example .env.local   # add GEMINI_API_KEY
npm run dev
```

Built during SLAY HACKS 2026, starting from the standard Vite React + TypeScript template.

Made by [Aamash Aziz](https://www.linkedin.com/in/aamash-aziz-2aaa81328/).
