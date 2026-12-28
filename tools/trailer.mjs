// Films the trailer from the real game and lays the sound under it.
//   node tools/trailer.mjs          film every shot, mix, encode   (a few minutes)
//   node tools/trailer.mjs mix      keep the shots already filmed, redo the sound
//   node tools/trailer.mjs crowd    refilm one shot, then mix
// Shots are in studio/shots.mjs, the words and their times in studio/narration.json.
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { SHOTS } from '../studio/shots.mjs'
import { pluck } from '../docs/play/js/audio.js'
const WORK = process.env.WORK || '.work/trailer', OUT = 'docs/media', RATE = 48000, FPS = 30, only = process.argv.slice(2); mkdirSync(WORK, { recursive: true }); mkdirSync(OUT, { recursive: true })
const ff = (args, input) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 30 })
const starts = {}; let end = 0; for (const [name, n] of SHOTS) { starts[name] = end; end += Math.round(n * FPS) / FPS }

// ---- Pictures
const todo = SHOTS.map(s => s[0]).filter(n => only.includes(n) || !only.length || !existsSync(`${WORK}/${n}.mp4`)), film = name => new Promise((ok, no) => spawn('node', ['tools/film.mjs', 'studio/shots.mjs', `${WORK}/${name}.mp4`, '1920', '1080', String(FPS)], { env: { ...process.env, SHOT: name }, stdio: 'inherit' }).on('close', code => code ? no(new Error(name)) : ok()))
await Promise.all([0, 1, 2].map(async () => { while (todo.length) await film(todo.shift()) }))

// ---- Sound
const read = file => { const b = ff(['-i', file, '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-']); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
const N = Math.ceil(end * RATE), track = () => [new Float32Array(N), new Float32Array(N)], fx = track(), hall = track(), out = track()
/** Lay a sound down: `at` seconds in, at a gain, a place from left to right, and a speed. */
const lay = (into, a, stereo, at, gain, pan = 0, rate = 1, from = 0, length = 1e9, fade = 0) => { const n = Math.min(length * RATE, (a.length / (stereo ? 2 : 1) - 2 - from * RATE) / rate), o = Math.round(at * RATE), l = Math.cos((pan + 1) * Math.PI / 4) * 1.414, r = Math.sin((pan + 1) * Math.PI / 4) * 1.414; for (let i = 0; i < n; i++) { const q = i + o; if (q < 0) continue; if (q >= N) break; const p = from * RATE + i * rate, k = p | 0, f = p - k, w = gain * (fade ? Math.min(1, i / (fade * RATE), (n - i) / (fade * RATE)) : 1), get = c => stereo ? a[k * 2 + c] * (1 - f) + a[k * 2 + 2 + c] * f : a[k] * (1 - f) + a[k + 1] * f; into[0][q] += get(0) * w * l; into[1][q] += get(1) * w * r } }
const index = JSON.parse(readFileSync('docs/play/audio/index.json')), files = new Map(), clip = f => { if (!files.has(f)) files.set(f, read('docs/play/audio/' + f)); return files.get(f) }, turn = {}, strings = new Map()
let cues = 0; for (const [name, seconds] of SHOTS) for (const c of JSON.parse(readFileSync(`${WORK}/${name}.json`))) {
  if (c.t > seconds) continue; const at = starts[name] + c.t; cues++
  if (c.effect) { const list = index.effects[c.effect]; if (list) lay(fx, clip(list[turn[c.effect] = ((turn[c.effect] ?? -1) + 1) % list.length]), true, at, c.gain * 0.85, c.pan, c.rate) } else { const base = Math.round(c.note / 4) * 4; if (!strings.has(base)) strings.set(base, pluck(146.832 * 2 ** (base / 12))); const a = strings.get(base), rate = 2 ** ((c.note - base) / 12) * 44100 / RATE; lay(fx, a, false, at, c.gain * 0.75, c.pan, rate); lay(hall, a, false, at, c.gain * c.send * 0.75, c.pan, rate) }
}
lay(fx, clip(index.ambience.canal.file), true, 0, 0.16, 0, 1, 0, starts.rain, 1.2); lay(fx, clip(index.ambience.rain.file), true, starts.rain + 0.6, 0.55, 0, 1, 0, 5.2, 0.7)
for (const [d, g] of [[0.031, 0.42], [0.047, 0.36], [0.071, 0.3], [0.109, 0.24], [0.167, 0.18], [0.251, 0.12], [0.379, 0.08]]) for (let c = 0; c < 2; c++) for (let i = (d * RATE) | 0; i < N; i++) fx[c][i] += hall[(c + (d * 1000 | 0)) % 2][i - (d * RATE | 0)] * g * 0.5
// The music leans out of the way of the voice.
const words = JSON.parse(readFileSync('studio/narration.json')), talking = t => words.some(w => t > w.start - 0.15 && t < w.end + 0.1); let duck = 1; const voice = read('studio/audio/narrator.mp3'), music = read('studio/audio/overture.mp3')
for (let i = 0; i < N; i++) { const t = i / RATE; if (i % 64 === 0) duck += ((talking(t) ? 0.5 : 1) - duck) * (talking(t) ? 0.012 : 0.004); for (let c = 0; c < 2; c++) out[c][i] = (voice[i * 2 + c] || 0) * 3.3 + (music[i * 2 + c] || 0) * 1.15 * duck + fx[c][i] * 0.62 }
const pcm = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const f = Math.min(1, i / 2400, (N - i) / (0.8 * RATE)); pcm[i * 2] = out[0][i] * f; pcm[i * 2 + 1] = out[1][i] * f }
ff(['-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', `${WORK}/raw.wav`], Buffer.from(pcm.buffer))
const report = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i '${WORK}/raw.wav' -af acompressor=threshold=-20dB:ratio=2.5:attack=8:release=180,loudnorm=I=-16:TP=-1.5:LRA=9:print_format=json -f null - 2>&1`]).toString(), m = JSON.parse(report.slice(report.lastIndexOf('{'), report.lastIndexOf('}') + 1))
ff(['-i', `${WORK}/raw.wav`, '-af', `acompressor=threshold=-20dB:ratio=2.5:attack=8:release=180,loudnorm=I=-16:TP=-1.5:LRA=9:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=48000`, `${WORK}/mix.wav`])

// ---- Together
writeFileSync(`${WORK}/list.txt`, SHOTS.map(s => `file '${s[0]}.mp4'`).join('\n'))
for (const [h, crf, rate, most] of [[1080, 22, '192k', 5900], [720, 24, '160k', 2600]]) ff(['-f', 'concat', '-safe', '0', '-i', `${WORK}/list.txt`, '-i', `${WORK}/mix.wav`, '-map', '0:v', '-map', '1:a', '-vf', `scale=-2:${h}:flags=lanczos,fade=in:0:8,fade=out:st=${(end - 0.7).toFixed(2)}:d=0.7,format=yuv420p`, '-r', String(FPS), '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', String(crf), '-maxrate', `${most}k`, '-bufsize', `${most * 2}k`, '-g', '60', '-c:a', 'aac', '-b:a', rate, '-movflags', '+faststart', '-shortest', `${OUT}/trailer-${h}p.mp4`])
ff(['-ss', '3.9', '-i', `${WORK}/lift.mp4`, '-frames:v', '1', '-q:v', '3', `${OUT}/poster.jpg`])
const stamp = t => `00:${String(t / 60 | 0).padStart(2, '0')}:${(t % 60).toFixed(3).padStart(6, '0')}`
writeFileSync(`${OUT}/trailer.vtt`, 'WEBVTT\n\n' + words.map((w, i) => `${i + 1}\n${stamp(w.start)} --> ${stamp(Math.min(w.end + 0.5, words[i + 1]?.start ?? end))}\n${w.text}\n`).join('\n'))
writeFileSync(`${OUT}/trailer.txt`, `Every Color Overboard: trailer transcript\n\n${words.map(w => `[${stamp(w.start).slice(3, 8)}] Narrator: ${w.text}`).join('\n')}\n\nMusic throughout. Every picture is the game, filmed one frame at a time.\n`)
console.log(`${end.toFixed(1)} s, ${cues} sounds from the game`)
