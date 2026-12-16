// Le vrai serveur face à un faux ESPN et un faux ntfy : une rencontre entière, un but annulé, un redémarrage, le mode sans spoil.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import { spawn } from 'node:child_process'
const pause = ms => new Promise(r => setTimeout(r, ms)), SITE = 'https://match.test', url = 'http://127.0.0.1:8395'
test('une rencontre suivie de bout en bout', async t => {
  let m = { st: 'pre', n: 'STATUS_SCHEDULED', s: { 1: 0, 2: 0 }, xi: 0 }; const recus = []; let code = 200, appels = 0
  const faux = http.createServer(async (q, r) => {
    if (q.method === 'POST') { let b = ''; for await (const x of q) b += x; recus.push(JSON.parse(b)); return r.end('{}') }
    appels++; r.statusCode = code
    r.end(JSON.stringify(/status$/.test(q.url) ? { type: { state: m.st, name: m.n } } : /score$/.test(q.url) ? { value: m.s[q.url.split('/').at(-2)] } : { entries: Array.from({ length: m.xi }, () => ({ starter: true })) }))
  }).listen(8396, '127.0.0.1')
  const dir = fs.mkdtempSync(os.tmpdir() + '/match-'); let p
  const lancer = async () => { p = spawn('node', ['site/server.mjs'], { env: { ...process.env, PORT: 8395, DATA_DIR: dir, SITE, PAS: 100, CORE: 'http://127.0.0.1:8396/l', NTFY_URL: 'http://127.0.0.1:8396', NTFY_TOPIC: 'x' }, stdio: ['ignore', 'ignore', 'inherit'] }); for (let i = 0; i < 50; i++) try { return await fetch(url + '/healthz') } catch { await pause(50) } }
  t.after(() => { p.kill(); faux.close() })
  const poste = (a, origin = SITE) => fetch(url + '/api/etat', { method: 'POST', headers: { origin }, body: JSON.stringify(a) })
  const etape = async (x, titres) => { recus.length = 0; m = { ...m, ...x }; await pause(350); assert.deepEqual(recus.map(r => r.title), titres) }
  await lancer()
  const suivi = { id: '9', lg: 'fra.1', t: Date.now(), h: { id: '1', n: 'Rennes' }, a: { id: '2', n: 'Évian' } }
  assert.equal((await poste({ suivre: suivi }, 'https://ailleurs')).status, 403)
  assert.equal((await poste({ suivre: { ...suivi, lg: '../x' } })).status, 400)
  assert.equal((await poste({ suivre: suivi })).status, 200)
  await etape({}, [])
  await etape({ xi: 11 }, ['Compositions'])
  await etape({ st: 'in', n: 'STATUS_FIRST_HALF' }, ["Coup d'envoi"])
  await etape({ s: { 1: 0, 2: 1 } }, ['But ! Évian'])
  assert.equal(recus[0].message, 'Rennes 0 – 1 Évian'); assert.equal(recus[0].click, SITE + '/#/match/fra.1/9')
  await etape({ s: { 1: 0, 2: 0 } }, ['But annulé, Évian'])
  p.kill(); await lancer(); await etape({}, [])
  await poste({ cache: true })
  await etape({ s: { 1: 1, 2: 0 } }, ['Match suivi'])
  assert.ok(!/Rennes|vian|But|match\/fra/.test(JSON.stringify(recus)))
  await poste({ voir: '9' })
  await etape({ n: 'STATUS_HALFTIME' }, ['Mi-temps'])
  code = 403; await pause(250); const avant = appels; await pause(500); assert.equal(appels, avant)   // refus : plus aucun appel
  code = 200; p.kill(); await lancer()
  await etape({ st: 'post', n: 'STATUS_FULL_TIME' }, ['Terminé'])
  const fin = appels; await pause(300); assert.equal(appels, fin)
  for (const c of ['/', '/manifest.webmanifest', '/icone.svg', '/icone.png']) assert.equal((await fetch(url + c)).status, 200, c)
  assert.equal((await fetch(url + '/server.mjs')).status, 404)
})
