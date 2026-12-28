// How long the campaign takes. `node tests/pace.mjs [strategy|all] [-v]`
// Each strategy plays in its own process, at most four at a time.
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { openSim, Player, STRATEGIES } from './player.mjs'
import { upgrades } from '../docs/play/js/words.js'
const verbose = process.argv.includes('-v')
const pick = process.argv[2] && process.argv[2] !== '-v' ? process.argv[2] : 'all'
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
if (pick === 'all' || pick.includes(',')) {
  const queue = pick.includes(',') ? pick.split(',') : Object.keys(STRATEGIES)
  const run = async () => { while (queue.length) await new Promise(done => {
    let text = ''
    const child = spawn(process.execPath, [process.argv[1], queue.shift(), ...(verbose ? ['-v'] : [])])
    child.stdout.on('data', d => text += d); child.stderr.on('data', d => text += d)
    child.on('close', code => { process.stdout.write(text); if (code) process.exitCode = 1; done() })
  }) }
  await Promise.all([run(), run(), run(), run()])
} else {
  const sim = await openSim(11), p = new Player(sim, pick), s = sim.s
  const won = p.campaign(5 * 3600)
  const buys = p.log.filter(l => l[1].startsWith('buy')).map(([t, w]) => [t, +w.split(' ')[1]])
  const fresh = buys.filter(([, id], i) => buys.findIndex(b => b[1] === id) === i)
  let gap = 0, at = 0
  fresh.forEach(([t], i) => { if (i && t - fresh[i - 1][0] > gap) { gap = t - fresh[i - 1][0]; at = t } })
  console.log(`== ${pick}: ${won ? 'finished' : `STUCK s${s.season} ${sim.call('game_open_done')}/${sim.call('game_open')} coins ${s.coins.toExponential(1)} debt ${s.debt_paid}`} ${clock(p.time)} | ${buys.length} buys, ${fresh.length} kinds, book ${s.book.toString(2).split('1').length - 1}, longest without a new kind ${clock(gap)} before ${clock(at)}`)
  console.log('   ' + p.log.filter(l => !l[1].startsWith('buy')).map(([t, w]) => `${clock(t)} ${w}`).join(' | '))
  if (process.env.OWN) writeFileSync(`${process.env.OWN}-${pick}.json`, JSON.stringify({ name: pick, own: [...s.own].flatMap((n, i) => n ? [i] : []) }))
  if (verbose) console.log('   ' + fresh.map(([t, id]) => `${clock(t)} ${upgrades[id][0]}`).join(' · '))
  if (!won) process.exitCode = 1
}
