// Optional network preview. Never overrides the deployed app, site config or data.
import {readFileSync as read,writeFileSync,mkdirSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
const lib=resolve(process.argv[2]||'../hannun-map-web')
const load=p=>read(p,'utf8')
const live=process.argv.includes('--live')
const pinned={
 'markers.mjs':'75abeede0ca5bc84e9dd6d89c7da01781f53b0628735570bffdef190530e0789',
 'geo.mjs':'8f144e6642c25bf2b42fc18b6f72c811f6a7255026591e542fd33059fe23e117',
 'placement.mjs':'765cb38ff15a6bc8674bbb1693c9b6cbc1b8871ceca6bf77ff0075fd7803360d',
 'popup.mjs':'4730aa9282f1d5339ae825c7b9157d2dda17b8c651adb64cb8ec85f2c5c04e0e',
 'filter-popup.mjs':'0a2eade37720645b91109f5e041b7f53696b5ddfa8985e1767b62aea242b3dbe',
 'ui.css':'f168a838a18e4a72836a5d898bca3a391d46a5d31e3706d2115000e28a594ebc'
}
function shared(path){
 const data=load(lib+'/src/'+path)
 assert.equal(createHash('sha256').update(data).digest('hex'),pinned[path],path+' requires v0.4.29 c5bff5e')
 return data
}
const imports={}
function add(name,js){
 imports[name]='data:text/javascript;base64,'+Buffer.from(js).toString('base64')
}
add('hannun/filters',shared('filter-popup.mjs'))
add('ev/filters',load('preview/filters.mjs'))
add('hannun/geo',shared('geo.mjs'))
add('hannun/markers',shared('markers.mjs').replace("'./geo.mjs'","'hannun/geo'").replace("'./placement.mjs'","'hannun/placement'"))
add('hannun/placement',shared('placement.mjs'))
add('hannun/popup',shared('popup.mjs'))
add('ev/live',load('preview/live.mjs'))
for(const file of readdirSync('public/js').filter(f=>f.endsWith('.js')&&!f.startsWith('data-status'))){
 let code=load('public/js/'+file).replaceAll("'../vendor/homecare/","'vendor/").replace(/(from |import\()['"]\.\//g,"$1'ev/")
 if(file==='map.js'){
   code=code.replace("import 'vendor/care-popup-geometry.js';","import * as geometry from 'hannun/popup';")
    .replace("import 'vendor/map-marker-placement.js';","import * as placement from 'hannun/placement';")
    .replaceAll('globalThis.CareMarkerPlacement.fit','placement.fit')
    .replaceAll('globalThis.CarePopupGeometry.focusCenter','geometry.focusCenter')
    .replace(/export const labelBudget = [\s\S]+?\n};/,"import {labelBudget} from 'hannun/markers'; export {labelBudget};")
   assert.ok(code.includes("from 'hannun/markers'")&&!code.includes('vendor/')&&code.includes('placement.fit(')&&code.includes('geometry.focusCenter('))
 }
 if(file==='app.js'){
  code="import {mountStationFilters} from 'ev/filters'\n"+code
   .replace('new URLSearchParams(location.search)',live?"new URLSearchParams(location.search)":"new URLSearchParams('demo=1')")
   .replace('function updateControls() {',`const updateChips=mountStationFilters({defaults:DEFAULT_FILTERS,change:changeFilters,reset:resetFilters})
function updateControls() {`)
   .replace("$('extraFilterCount').textContent = count;", "updateChips(state.filters); $('extraFilterCount').textContent = count;")
   .replace("setMobileView('map');\nawait initialGeolocation();",live?"setMobileView('map');":"setMobileView('list');")
   .replace('await initializeMap();',live?'await initializeMap();':load('preview/schematic.js'))
  if(live){
    code="import {monitor} from 'ev/live'\n"+code.replace('const adManager =', 'const showSource=monitor(liveStatus);\nconst adManager =')
      .replace('state.manifest = manifest;', 'state.manifest = manifest; showSource(manifest);')
      .replace("state.center, DEFAULT_BROWSE_ZOOM);","state.center, 17);")
      .replace('evchargingstation:favorites:v1','evchargingstation:preview-favorites:v1')
    assert.ok(!code.includes('previewPoint')&&!code.includes('await initialGeolocation();')&&code.includes('showSource(manifest)'))
  }
  assert.ok(code.includes('updateChips(state.filters)'))
 }
 add('ev/'+file,code)
}
const styles=['app','layout','details','map-focus','ads'].map(n=>load('public/css/'+n+'.css')).join('\n')
const css=shared('ui.css').split('\n').filter(x=>x.startsWith('.hn-active-filters')).join('\n')
const body=load('public/index.html').split('<body>')[1].split('</body>')[0]
 .replace('./icon-192.png?v=20261030','data:image/png;base64,'+read('public/icon-192.png').toString('base64'))
 .replaceAll('href="./"','href="#results"').replace('체험 종료','결과 보기').replace('화면 체험 중','공통 v0.4.29 · 미리보기')
 .replace(/<script[^>]*>[\s\S]*?<\/script>/g,'').replace(/<div class="hannun-startup".*$/m,'')
 .replace(/href="\.\/data-status.html"/g,'href="#results"')
mkdirSync('.cache',{recursive:true})
const production='https://softm.github.io/evchargingstation/'
const setup=live?'<script>'+load('public/config.js')+`
window.EV_CONFIG={...window.EV_CONFIG,dataBaseUrl:'${production}data/',statusApiBaseUrl:['https://127.0.0.1:4187','https://localhost:4187'].includes(location.origin)?'/api':window.EV_CONFIG.statusApiBaseUrl,naverMapClientId:location.protocol==='file:'?'':window.EV_CONFIG.naverMapClientId}
</script>`:''
const remote=live?' https://unpkg.com https://*.naver.com https://*.pstatic.net https://*.naver.net':''
writeFileSync(live?'.cache/ev-map-preview.html':'.cache/ev-preview.html',`<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${live?'upgrade-insecure-requests; ':''}default-src 'none'; style-src 'unsafe-inline'${remote}; script-src 'unsafe-inline' data:${remote}; img-src data: blob:${remote} https://tile.openstreetmap.org; connect-src 'self' https://softm.github.io https://evchargingstation-status.vercel.app${remote}">
<title>충전한눈 · 공통 0.4.29 미리보기</title>
<style>${styles}\n${css}
.ev-preview-state{border-radius:10px;padding:6px 10px;font:600 12px/1.45 system-ui;background:#e6f3ed;color:#174438}
.search-panel .hn-active-filters{background:white;max-height:82px;overflow:auto}
${live?'':`
#map{background:linear-gradient(145deg,#eaf4ef,#d6e7ea)}
#map button{white-space:nowrap;position:absolute;transform:translate(-50%,-50%);padding:7px 10px;border-radius:12px;border:2px solid white;background:#106057;color:white;font-weight:700;box-shadow:0 2px 6px #2343}
#map button[aria-pressed=true]{background:#264db5}
#map::before{content:"가상 위치도 · v0.4.29";position:absolute;left:16px;bottom:18%;color:#315663}
#locateButton,.power-legend,.map-legend,#searchThisArea,.sidebar-footer{display:none!important}
.search-panel .hn-active-filters{max-height:82px;overflow:auto}
@media(max-width:760px){#map button{font-size:11px;padding:5px 6px}#map::before{top:6px;bottom:auto;left:auto;right:12px;font-size:11px}.search-panel .hn-active-filters{background:white;border-radius:12px;padding:4px}}
`}
</style>${setup}<script type="importmap">${JSON.stringify({imports})}</script><body>${body}
<script type="module">import 'ev/app.js'</script></body></html>`)
