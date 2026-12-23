// Draws the profile's images into assets/, in a light and a dark version.
// Run daily by .github/workflows/refresh.yml, or by hand:
//   GITHUB_TOKEN=$(gh auth token) node scripts/build.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const LOGIN = 'madhaveng'
const here = (path) => new URL(path, import.meta.url)
const { faces } = JSON.parse(readFileSync(here('glyphs.json'), 'utf8'))

// The images have no background of their own: these sit on GitHub's page colour.
const THEMES = {
  light: {
    ink: '#0b1d33', muted: '#5b6678', line: '#dfe2e7', gold: '#b9975b',
    heat: ['#eef0f3', '#c9d0da', '#8d9bb0', '#3f5370', '#b9975b'],
  },
  dark: {
    ink: '#f0ece3', muted: '#9aa4b2', line: '#2b323c', gold: '#d0ac6c',
    heat: ['#1a2029', '#39424f', '#6c7888', '#c3cad4', '#d0ac6c'],
  },
}

// ---------------------------------------------------------------- text

const round = (n) => Math.round(n * 100) / 100

function measure(face, size, text) {
  const { upm, glyphs, kern } = faces[face]
  let width = 0
  const chars = [...text]
  chars.forEach((c, i) => {
    width += (glyphs[c] ?? glyphs['?'])[0] + (kern[c + chars[i + 1]] ?? 0)
  })
  return (width / upm) * size
}

/** Text as an outline, so it looks the same on every device. */
function text(face, size, x, y, value, fill, { anchor = 'start', tracking = 0, attrs = '' } = {}) {
  const { upm, glyphs, kern } = faces[face]
  const chars = [...value]
  const width = measure(face, size, value) + tracking * (chars.length - 1)
  let at = anchor === 'end' ? x - width : anchor === 'middle' ? x - width / 2 : x
  const scale = size / upm
  let d = ''
  chars.forEach((c, i) => {
    const [advance, commands] = glyphs[c] ?? glyphs['?']
    for (const [op, ...points] of commands) {
      d += op + points.map((n, j) => round(j % 2 ? y - n * scale : at + n * scale)).join(' ')
    }
    at += (advance + (kern[c + chars[i + 1]] ?? 0)) * scale + tracking
  })
  return `<path d="${d}" fill="${fill}"${attrs && ` ${attrs}`}/>`
}

const escape = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

const svg = (width, height, label, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escape(label)}">` +
  `<title>${escape(label)}</title>` +
  `${body}</svg>\n`

const card = (w, h, t) =>
  `<rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="10" fill="none" stroke="${t.line}"/>`

/** The DeepAleph mark, its ids made unique so one image can hold it safely. */
function mark(theme, x, y, size) {
  const source = readFileSync(here(`mark-${theme}.svg`), 'utf8')
  const inner = source
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 512 512" fill="none">${inner}</svg>`
}

// -------------------------------------------------------------- images

function banner(t) {
  return svg(
    840, 168, 'Madhav Gupta. Building DeepAleph.',
    text('serif', 60, -3, 86, 'Madhav Gupta', t.ink) +
      `<rect x="1" y="116" width="28" height="2.5" rx="1.25" fill="${t.gold}"/>` +
      text('sans', 18, 42, 123.5, 'Building DeepAleph', t.muted),
  )
}

function project(t, { name, idea, how, note, icon }) {
  const W = 840, H = 134 + how.length * 26
  return svg(
    W, H, [`${name}: ${idea}`, ...how].join(' '),
    card(W, H, t) + icon +
      text('serif', 25, 122, 58, name, t.ink) +
      text('sans', 15.5, 122, 90, idea, t.ink) +
      how.map((line, i) => text('sans', 15.5, 122, 116 + i * 26, line, t.muted)).join('') +
      text('sans', 13.5, W - 30, 57, note, t.muted, { anchor: 'end' }),
  )
}

/** A contact sheet with one frame picked out, for jevreel. */
const sheet = (t) =>
  [...Array(9).keys()]
    .map((i) => `<rect x="${32 + (i % 3) * 21}" y="${69 + Math.floor(i / 3) * 17}" width="18" height="14" rx="2.5" fill="${i === 5 ? t.gold : t.heat[1]}"/>`)
    .join('')

function contributions(t, stats) {
  const W = 840, H = 250
  const left = 0, top = 122, step = 15.93, cell = 12.4
  const weeks = stats.weeks
  const cells = weeks
    .map((week, i) => {
      const x = round(left + i * step)
      return `<g>` +
        week.map((day) => `<rect x="${x}" y="${round(top + day.weekday * step)}" width="${cell}" height="${cell}" rx="2.6" fill="${t.heat[day.level]}"/>`).join('') +
        '</g>'
    })
    .join('')
  let lastLabel = -9
  const months = weeks
    .map((week, i) => {
      const month = week[0].date.slice(5, 7)
      if (i === 0 || weeks[i - 1][0].date.slice(5, 7) === month || i - lastLabel < 3 || i > weeks.length - 3) return ''
      lastLabel = i
      const name = new Date(`${week[0].date}T00:00:00Z`).toLocaleString('en', { month: 'short', timeZone: 'UTC' })
      return text('sans', 11, left + i * step, top - 9, name, t.muted)
    })
    .join('')
  const facts = [
    [stats.year.toLocaleString('en'), 'in the last year'],
    [`${stats.streak} ${stats.streak === 1 ? 'day' : 'days'}`, 'longest streak'],
    [String(stats.best), 'on the busiest day'],
  ]
  const side = facts
    .map(([value, label], i) => {
      const x = 424 + i * 150
      return text('serif', 24, x, 44, value, t.ink) + text('sans', 13, x, 70, label, t.muted)
    })
    .join('')
  return svg(
    W, H,
    `${stats.total.toLocaleString('en')} GitHub contributions since ${stats.since}, ${stats.year.toLocaleString('en')} of them in the last year`,
    text('serif', 46, -1, 44, stats.total.toLocaleString('en'), t.ink) +
      text('sans', 13, 1, 70, `contributions since ${stats.since}`, t.muted) +
      side + months + cells +
      text('sans', 11, W, H - 4, `Updated ${stats.updated}`, t.muted, { anchor: 'end' }),
  )
}

// ---------------------------------------------------------------- data

async function github(query) {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'user-agent': 'profile-readme' },
    body: JSON.stringify({ query }),
  })
  const body = await response.json()
  if (!response.ok || body.errors || !body.data?.user) throw new Error(JSON.stringify(body).slice(0, 500))
  return body.data
}

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 }

async function load() {
  const now = new Date()
  const { user } = await github(`{user(login:"${LOGIN}"){contributionsCollection{contributionYears}}}`)
  const years = user.contributionsCollection.contributionYears.toSorted()
  const calendar = 'contributionCalendar{totalContributions weeks{contributionDays{date weekday contributionCount contributionLevel}}}'
  const data = await github(
    `{user(login:"${LOGIN}"){recent:contributionsCollection{${calendar}}` +
      years.map((y) => ` y${y}:contributionsCollection(from:"${y}-01-01T00:00:00Z",to:"${y}-12-31T23:59:59Z"){${calendar}}`).join('') +
      '} jevreel:repository(owner:"DeepAleph",name:"jevreel"){stargazerCount}}',
  )
  const days = years.flatMap((y) =>
    data.user[`y${y}`].contributionCalendar.weeks.flatMap((week) => week.contributionDays),
  )
  let streak = 0, run = 0, best = 0
  for (const { contributionCount } of days) {
    run = contributionCount ? run + 1 : 0
    streak = Math.max(streak, run)
    best = Math.max(best, contributionCount)
  }
  const recent = data.user.recent.contributionCalendar
  return {
    since: years[0],
    total: years.reduce((sum, y) => sum + data.user[`y${y}`].contributionCalendar.totalContributions, 0),
    year: recent.totalContributions,
    streak,
    best,
    weeks: recent.weeks.map((week) =>
      week.contributionDays.map((day) => ({ date: day.date, weekday: day.weekday, level: LEVEL[day.contributionLevel] })),
    ),
    updated: now.toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }),
    stars: data.jevreel.stargazerCount,
  }
}

const stats = await load()
mkdirSync(here('../assets/'), { recursive: true })
for (const [theme, t] of Object.entries(THEMES)) {
  const images = {
    banner: banner(t),
    deepaleph: project(t, {
      name: 'DeepAleph', note: 'deepaleph.com', icon: mark(theme, 28, 59, 68),
      idea: 'An engine that treats a library the way an IDE treats a codebase.',
      how: ['Structure-aware reading, visual inspection and region-level citations, with a', 'source-checked knowledge graph and a canvas you share with the agent.'],
    }),
    jevreel: project(t, {
      name: 'jevreel', note: `Python · ${stats.stars} stars`, icon: sheet(t),
      idea: 'grep for video, built for coding agents.',
      how: ['Lays footage out as contact sheets, judges them in parallel, then verifies the', 'best hits on full frames. No embeddings, no vector store.'],
    }),
    contributions: contributions(t, stats),
  }
  for (const [name, image] of Object.entries(images)) writeFileSync(here(`../assets/${name}-${theme}.svg`), image)
}
console.log({ ...stats, weeks: stats.weeks.length })
