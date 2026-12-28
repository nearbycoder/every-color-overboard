// Turns the @repr(C) records in src/ into the views that the browser reads.
// The page never guesses at an offset: this file works out C layout from the
// Blood source and then checks the total against the compiled module.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const source = readdirSync('src').filter(f => f.endsWith('.blood') && !f.includes('_tests'))
  .map(f => readFileSync('src/' + f, 'utf8')).join('\n')

const constants = {}
for (const [, name, value] of source.matchAll(/^pub const (\w+): (?:u64|u32|f32|f64) = ([0-9._]+)$/gm))
  constants[name] = Number(value.replaceAll('_', ''))

const scalars = { u32: 4, f32: 4, f64: 8 }
const records = {}
const layout = {}
function measure(name) {
  if (scalars[name]) return { size: scalars[name], align: scalars[name] }
  if (layout[name]) return layout[name]
  const body = records[name]
  assert(body, 'Unknown type ' + name)
  let at = 0, align = 4
  const fields = {}
  for (const [field, type, count] of body) {
    const one = measure(type)
    at = Math.ceil(at / one.align) * one.align
    fields[field] = [type, at, count]
    at += one.size * (count || 1)
    align = Math.max(align, one.align)
  }
  return layout[name] = { size: Math.ceil(at / align) * align, align, fields }
}
for (const [, name, body] of source.matchAll(/@repr\(C\).*?\npub struct (\w+) \{([^]*?)\n\}/g))
  records[name] = body.split('\n').map(l => l.split('//')[0].trim()).filter(Boolean).map(line => {
    const m = line.match(/^(\w+): (?:\[(\w+); (\w+)\]|(\w+)) = /)
    assert(m, 'Unrecognised field: ' + line)
    return [m[1], m[2] || m[4], m[2] ? Number(m[3]) || constants[m[3]] : 0]
  })
for (const name in records) measure(name)

const module = await WebAssembly.compile(readFileSync(process.argv[2]))
assert.deepEqual(WebAssembly.Module.imports(module), [], 'The simulation must be freestanding')
const { exports: wasm } = await WebAssembly.instantiate(module)
wasm.__wasm_call_ctors?.()
assert.equal(wasm.game_size(), layout.Game.size, 'C layout mismatch')

// ---- The words. They live beside the rules they describe.
const file = name => readFileSync('src/' + name + '.blood', 'utf8')
const lines = (text, parts) => [...text.matchAll(/^\/\/ (.+)$/gm)].map(m => m[1].split(' | ')).filter(p => p.length === parts)
const upgrades = []
for (const [, name, does, id] of file('shop').matchAll(/^\/\/\/ (.+?) \| (.+)\npub const \w+: u64 = (\d+)$/gm)) upgrades[id] = [name, does]
const beats = []
for (const [, who, line, id] of file('story').matchAll(/^\/\/ (\w+) \| (.+)\npub const \w+: u64 = (\d+)$/gm)) beats[id] = [who, line]
const city = file('city')
const words = {
  upgrades, beats,
  barks: lines(file('story'), 3),
  places: lines(city.slice(0, city.indexOf('pub fn site')), 2),
  patterns: lines(file('patterns'), 4),
  groups: lines(file('choice'), 2),
  gifts: lines(file('gifts').slice(0, file('gifts').indexOf('pub const GIFTS')), 2),
  manners: lines(file('gifts').slice(file('gifts').indexOf('pub const GIFTS')), 2),
  palettes: lines(file('inks'), 2),
  rules: lines(file('season').slice(0, file('season').indexOf('pub fn debt')), 2),
  commissions: lines(file('commissions'), 2)
}
const expected = { upgrades: constants.UPGRADES, beats: constants.BEATS, barks: 12, places: constants.SPOTS, patterns: constants.PATTERNS, rules: 6, groups: constants.GROUPS, gifts: constants.GIFTS, manners: constants.MANNERS, palettes: constants.PALETTES, commissions: constants.COMMISSIONS }
for (const k in expected) {
  assert.equal(words[k].length, expected[k], 'Missing words: ' + k)
  assert(!words[k].includes(undefined), 'A gap in ' + k)
}

const out = ['// Generated from src/*.blood by tools/bindings.mjs. Do not edit.']
out.push('export const layout = ' + JSON.stringify(Object.fromEntries(
  Object.entries(layout).map(([k, v]) => [k, { size: v.size, fields: v.fields }]))))
out.push('export const K = ' + JSON.stringify(constants))
if (process.argv[3] !== '--quiet') console.log('state', layout.Game.size, 'bytes,', Object.keys(constants).length, 'constants, no imports')
writeFileSync('docs/play/js/layout.js', out.join('\n') + '\n')
writeFileSync('docs/play/js/words.js', '// Generated from src/*.blood by tools/bindings.mjs. Do not edit.\n' +
  Object.entries(words).map(([k, v]) => `export const ${k} = ${JSON.stringify(v, null, 1).replace(/\[\n  /g, '[').replace(/,\n  /g, ', ').replace(/\n \]/g, ']')}`).join('\n') + '\n')
