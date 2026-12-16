// Écrit apercu.html : la vraie page, avec des réponses ESPN enregistrées ramenées à aujourd'hui. node apercu.mjs
import fs from 'node:fs'
const lire=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8'),sur=x=>x.replace(/</g,'\\u003c')
const faux=`<script>
const EX={'fra.1':${sur(lire('exemples/fra.1.json'))},'eng.1':${sur(lire('exemples/eng.1.json'))}},FICHE=${sur(lire('exemples/fiche.json'))};let ETAT={cache:false,vus:[],suivis:{}}
window.fetch=async(u,o={})=>{u=String(u);let r
 if(u.includes('api/etat')){if(o.method==='POST'){const a=JSON.parse(o.body);if('cache'in a)ETAT={...ETAT,cache:a.cache,vus:[]};if(a.voir)ETAT.vus.push(a.voir);if(a.suivre)ETAT.suivis[a.suivre.id]=a.suivre;if(a.lacher)delete ETAT.suivis[a.lacher]}r=structuredClone(ETAT)}
 else if(u.includes('/summary'))r=FICHE
 else{const lg=u.split('/soccer/')[1].split('/')[0],d=u.slice(-8),iso=d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6);r=structuredClone(EX[lg]??{events:[]})
  r.events.forEach((e,i)=>{const c=e.competitions[0],t=i%3===1?{displayClock:"63'",type:{state:'in',name:'STATUS_SECOND_HALF'}}:i%3===2?{displayClock:'',type:{state:'pre',name:'STATUS_SCHEDULED'}}:e.status;e.date=c.date=iso+e.date.slice(10);e.status=c.status=t})}
 return new Response(JSON.stringify(r))}
</script>`
fs.writeFileSync('apercu.html',lire('site/index.html').replace(/<link rel="(manifest|icon)"[^>]*>/g,'').replace('<script>',()=>faux+'<script>'))
