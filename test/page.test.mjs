// La page entière dans Chrome, à 390 px. PLAYWRIGHT = dossier de playwright-core.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
test('liste, fiche, sans spoil, suivi',{skip:!process.env.PLAYWRIGHT},async t=>{
 execFileSync('node',['apercu.mjs'])
 const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT),b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage']});t.after(()=>b.close())
 for(const colorScheme of['light','dark']){
  const p=await b.newPage({viewport:{width:390,height:844},colorScheme,locale:'fr-FR'}),err=[];p.on('pageerror',e=>err.push(String(e)))
  await p.goto('file://'+process.cwd()+'/apercu.html');await p.waitForSelector('a[href*="/match/"]')
  const large=async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390)
  assert.ok(await p.locator('a[href*="/match/"]').count()>=8);await large()
  assert.ok(await p.locator('[data-jour],[data-date]').count()>=2)
  await p.locator('[data-suivre]').first().click();await p.waitForTimeout(300);assert.equal(await p.locator('[data-suivre][aria-pressed=true]').count(),1)
  await p.locator('[data-cache]').first().click();await p.waitForTimeout(400);assert.ok(!/\b2\b[\s–-]+1\b/.test(await p.locator('main').innerText()))
  await p.evaluate(()=>{location.hash='#/match/fra.1/401876369'});await p.waitForSelector('[data-voir]');assert.ok(!/4\s*–\s*2/.test(await p.locator('main').innerText()))
  await p.locator('[data-voir]').first().click();await p.waitForTimeout(400);assert.match(await p.locator('main').innerText(),/4\s*–\s*2/)
  const compo=p.locator('[data-onglet=compo]');if(await compo.count())await compo.click()
  await p.waitForTimeout(200);assert.equal(await p.locator('.j').count(),22);await large()
  for(const x of await p.locator('button:visible').all()){const r=await x.boundingBox();assert.ok(r.height>=40,'bouton trop petit')}
  await p.locator('[data-retour]').first().click();await p.waitForSelector('a[href*="/match/"]');assert.deepEqual(err,[]);await p.close()
 }
})
