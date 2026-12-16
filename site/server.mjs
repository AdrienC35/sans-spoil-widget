// Matchs en direct : sert la page, garde les réglages d'Adrien, surveille les matchs suivis. Sans dépendance.
// La page lit ESPN depuis le navigateur ; le serveur n'interroge que les matchs suivis, une fois par minute.
import http from 'node:http'
import fs from 'node:fs'
const { HOST = '127.0.0.1', PORT = 8080, DATA_DIR = '.', NTFY_URL, NTFY_TOPIC, NTFY_TOKEN, SITE = 'http://127.0.0.1:8080', CORE = 'https://sports.core.api.espn.com/v2/sports/soccer/leagues', PAS = 60000 } = process.env
const fichier = DATA_DIR + '/etat.json', MIN = 60000
let e = { cache: false, vus: [], suivis: {}, obs: {} }, pause = 0
try { e = { ...e, ...JSON.parse(fs.readFileSync(fichier)) } } catch { /* premier lancement */ }
const garder = () => { fs.writeFileSync(fichier + '.tmp', JSON.stringify(e)); fs.renameSync(fichier + '.tmp', fichier) }
const public_ = () => ({ cache: e.cache, vus: e.vus, suivis: e.suivis })
const texte = (x, n) => typeof x === 'string' && x.length > 0 && x.length <= n

function agir(a) {
  if (typeof a.cache === 'boolean') { e.cache = a.cache; e.vus = [] }
  else if (/^\d{1,12}$/.test(a.voir)) e.vus = [...new Set([...e.vus, a.voir])].slice(-200)
  else if (/^\d{1,12}$/.test(a.lacher)) { delete e.suivis[a.lacher]; delete e.obs[a.lacher] }
  else if (a.suivre && /^\d{1,12}$/.test(a.suivre.id) && /^[a-z0-9._]{3,40}$/.test(a.suivre.lg) && Number.isFinite(a.suivre.t) && ['h', 'a'].every(k => /^\d{1,9}$/.test(a.suivre[k]?.id) && texte(a.suivre[k]?.n, 60))) {
    const { id, lg, t, h, a: ext } = a.suivre
    e.suivis[id] = { lg, t, h: { id: h.id, n: h.n }, a: { id: ext.id, n: ext.n } }
  } else return false
  garder(); return true
}

const lire = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(10000) }); if (!r.ok) throw Object.assign(Error('ESPN ' + r.status), { code: r.status }); return r.json() }
async function prevenir(id, titre, message) {
  if (!NTFY_URL) return
  const cache = e.cache && !e.vus.includes(id), m = e.suivis[id]
  const corps = cache ? { topic: NTFY_TOPIC, title: 'Match suivi', message: 'Activité sur un match suivi', click: SITE } : { topic: NTFY_TOPIC, title: titre, message, click: `${SITE}/match/${m.lg}/${id}` }
  await fetch(NTFY_URL, { method: 'POST', headers: NTFY_TOKEN ? { authorization: 'Bearer ' + NTFY_TOKEN } : {}, body: JSON.stringify(corps), signal: AbortSignal.timeout(10000) }).catch(x => console.error('ntfy', x.message))
}
async function surveiller(id) {
  const m = e.suivis[id], base = `${CORE}/${m.lg}/events/${id}/competitions/${id}`, avant = e.obs[id], noms = `${m.h.n} – ${m.a.n}`
  const { type } = await lire(base + '/status'), o = { st: type.state, mt: /HALFTIME/.test(type.name), h: 0, a: 0, compo: avant?.compo ?? false }
  if (o.st !== 'pre') [o.h, o.a] = await Promise.all(['h', 'a'].map(async k => (await lire(`${base}/competitors/${m[k].id}/score`)).value ?? 0))
  else if (!o.compo) o.compo = await lire(`${base}/competitors/${m.h.id}/roster`).then(r => (r.entries ?? []).filter(x => x.starter).length === 11, () => false)
  if (!e.suivis[id]) return                                  // lâché pendant la lecture
  e.obs[id] = o; garder()                                    // noté avant d'envoyer : jamais deux fois la même alerte
  if (!avant) return
  const score = `${m.h.n} ${o.h} – ${o.a} ${m.a.n}`
  if (o.compo && !avant.compo) await prevenir(id, 'Compositions', noms)
  if (avant.st === 'pre' && o.st === 'in') await prevenir(id, "Coup d'envoi", noms)
  for (const k of ['h', 'a']) if (o[k] !== avant[k]) await prevenir(id, o[k] > avant[k] ? `But ! ${m[k].n}` : `But annulé, ${m[k].n}`, score)
  if (o.mt && !avant.mt) await prevenir(id, 'Mi-temps', score)
  if (o.st === 'post' && avant.st !== 'post') await prevenir(id, 'Terminé', score)
}
async function tour() {
  const t = Date.now()
  for (const [id, m] of Object.entries(e.suivis)) {
    if (t - m.t > 3 * 24 * 60 * MIN) { delete e.suivis[id]; delete e.obs[id]; garder(); continue }
    if (t < pause || m.t - t > 75 * MIN || t - m.t > 5 * 60 * MIN || e.obs[id]?.st === 'post') continue
    try { await surveiller(id) } catch (x) { console.error(id, x.message); if (x.code === 403 || x.code === 429) pause = t + 30 * MIN }   // ESPN refuse : on le laisse tranquille
  }
  setTimeout(tour, +PAS)
}

const pages = { '/foot.apk': ['foot.apk', 'application/vnd.android.package-archive'], '/': ['index.html', 'text/html'], '/icone.svg': ['icone.svg', 'image/svg+xml'], '/icone.png': ['icone.png', 'image/png'], '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'] }
http.createServer(async (q, r) => {
  const rendre = (c, x) => { r.writeHead(c, { 'content-type': 'application/json', 'cache-control': 'no-store' }); r.end(JSON.stringify(x)) }, url = q.url.split('?')[0]
  if (/^\/match\/[a-z0-9._]{3,40}\/\d{1,12}(\/cache)?$/.test(url)) { r.writeHead(302, { location: '/#' + url, 'cache-control': 'no-store' }); return r.end() }   // lien du widget : survit à la connexion
  if (url === '/healthz') return rendre(200, { ok: true })
  if (url === '/api/etat' && q.method === 'GET') return rendre(200, public_())
  if (url === '/api/etat' && q.method === 'POST') {
    if (q.headers.origin !== SITE) return rendre(403, { erreur: 'origine refusée' })
    let b = ''; for await (const x of q) if ((b += x).length > 2000) return rendre(413, {})
    try { return agir(JSON.parse(b)) ? rendre(200, public_()) : rendre(400, {}) } catch { return rendre(400, {}) }
  }
  const p = q.method === 'GET' && pages[url]
  if (!p) return rendre(404, {})
  r.writeHead(200, { 'content-type': p[1] + (/text|json|svg/.test(p[1]) ? '; charset=utf-8' : ''), 'cache-control': 'no-cache', 'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' https://a.espncdn.com; connect-src 'self' https://site.api.espn.com" })
  r.end(fs.readFileSync(new URL(p[0], import.meta.url)))
}).listen(+PORT, HOST, () => { console.log(`match sur ${HOST}:${PORT}`); tour() })
