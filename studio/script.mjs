// The recording script: every spoken line, timed, split by speaker into takes.
// `node studio/script.mjs` prints it. The words themselves live in src/story.blood.
import { beats, barks } from '../docs/play/js/words.js'

export const CAST = {
  Osk: 'A gondolier in his late sixties. Low, dry, weathered and kind. Unhurried, plain-spoken, jokes without announcing them. Never sentimental on purpose. A slight Mediterranean colour to otherwise easy English.',
  Neris: 'A marbler, about thirty. Warm, low, quick-witted and direct. Speaks half to herself while her hands are busy. Wry rather than sweet, and moved more than she lets on.',
  Pim: 'A nine-year-old apprentice. Bright, breathless and completely serious about dots.',
  Sabela: 'A precise apprentice of about sixteen. Crisp, level and certain, with a hidden streak of pride.',
  Tov: 'A dreamy apprentice of about seventeen. Soft, slow, slightly elsewhere, amused by his own thoughts.'
}

export const lines = [
  ...beats.map(([who, text], i) => ({ id: 'b' + i, who, text })),
  ...barks.map(([who, , text], i) => ({ id: 'k' + i, who, text }))
]

/** Takes of at most `limit` seconds: { who, seconds, rows: [{ id, start, end, text }] } */
export function takes(limit = 80) {
  const out = []
  for (const who of Object.keys(CAST)) {
    let take = null, t = 0
    for (const line of lines.filter(l => l.who === who)) {
      const long = Math.max(1.3, line.text.split(/\s+/).length / 2.35 + 0.35 + (line.text.match(/[.,?!]/g) || []).length * 0.16)
      if (!take || t + long > limit) out.push(take = { who, rows: [], seconds: 0 }), t = 0.4
      take.rows.push({ id: line.id, start: +t.toFixed(2), end: +(t + long).toFixed(2), text: line.text })
      t += long + 0.95
      take.seconds = Math.ceil(t * 10) / 10
    }
  }
  return out
}
if (process.argv[1] === new URL(import.meta.url).pathname) console.log(JSON.stringify(takes(), null, 1))
