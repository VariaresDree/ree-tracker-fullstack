// A set's name, worked out from its title. Pure; no I/O.
// Titles look like "Algebra - Test (MATH) CG2026A": topic, part, subject tag, series.

const SERIES_RE = /\s+([A-Z]{1,3}\d{4}[A-Z]?)$/
const TAG_RE = /\s*\((MATH|ESAS|EE)\)$/i
const SPLIT_RE = /\s+[-–—]\s+/

function takeTag(text) {
  const m = text.match(TAG_RE)
  if (!m) return { text, subject: null }
  return { text: text.slice(0, m.index).trim(), subject: m[1].toUpperCase() }
}

export function setLabel(title) {
  const original = String(title ?? '').replace(/\s+/g, ' ').trim()
  if (!original) return { name: '', part: null, series: null, subject: null }

  let rest = original
  let series = null
  const sm = rest.match(SERIES_RE)
  if (sm) {
    series = sm[1]
    rest = rest.slice(0, sm.index).trim()
  }

  const tagged = takeTag(rest)
  rest = tagged.text
  let subject = tagged.subject

  let name = rest
  let part = null
  const split = rest.match(SPLIT_RE)
  if (split) {
    name = rest.slice(0, split.index).trim()
    part = rest.slice(split.index + split[0].length).trim()
    if (!subject) {
      const t = takeTag(part)
      part = t.text
      subject = t.subject
    }
    if (!part) part = null
  }

  if (!name) name = original
  return { name, part, series, subject }
}

export function labelText(label) {
  return label.part ? `${label.name} · ${label.part}` : label.name
}
