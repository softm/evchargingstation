// Offline-only demo. Never overrides the deployed app, site config or data.
import {readFileSync as read,writeFileSync,mkdirSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
const lib=resolve(process.argv[2]||'../hannun-map-web')
const load=p=>read(p,'utf8')
const pinned={
 'filter-popup.mjs':'0a2eade37720645b91109f5e041b7f53696b5ddfa8985e1767b62aea242b3dbe',
 'ui.css':'2080ac1e581fb4a0b3460bfb56ac93d3216b02a626306962f16e6e28713e0e09'
}
function shared(path){
 const data=load(lib+'/src/'+path)
 assert.equal(createHash('sha256').update(data).digest('hex'),pinned[path],path+' requires v0.4.27 f0f274c')
 return data
}
const imports={}
function add(name,js){
 imports[name]='data:text/javascript;base64,'+Buffer.from(js).toString('base64')
}
add('hannun/filters',shared('filter-popup.mjs'))
add('ev/filters',load('preview/filters.mjs'))
for(const file of readdirSync('public/vendor/homecare').filter(f=>f.endsWith('.js')))add('vendor/'+file,load('public/vendor/homecare/'+file))
for(const file of readdirSync('public/js').filter(f=>f.endsWith('.js')&&!f.startsWith('data-status'))){
 let code=load('public/js/'+file).replaceAll("'../vendor/homecare/","'vendor/").replace(/(from |import\()['"]\.\//g,"$1'ev/")
 if(file==='app.js'){
  code="import {mountStationFilters} from 'ev/filters'\n"+code
   .replace('new URLSearchParams(location.search)',"new URLSearchParams('demo=1')")
   .replace('function updateControls() {',`const updateChips=mountStationFilters({defaults:DEFAULT_FILTERS,change:changeFilters,reset:resetFilters})
function updateControls() {`)
   .replace("$('extraFilterCount').textContent = count;", "updateChips(state.filters); $('extraFilterCount').textContent = count;")
   .replace("setMobileView('map');\nawait initialGeolocation();","setMobileView('list');")
   .replace('await initializeMap();',load('preview/schematic.js'))
  assert.ok(code.includes('updateChips(state.filters)')&&code.includes('demo=1')&&code.includes('previewPoint'))
 }
 add('ev/'+file,code)
}
const styles=['app','layout','details','map-focus','ads'].map(n=>load('public/css/'+n+'.css')).join('\n')
const css=shared('ui.css').split('\n').filter(x=>x.startsWith('.hn-active-filters')).join('\n')
const body=load('public/index.html').split('<body>')[1].split('</body>')[0]
 .replace('./icon-192.png?v=20261030','data:image/png;base64,'+read('public/icon-192.png').toString('base64'))
 .replaceAll('href="./"','href="#results"').replace('체험 종료','결과 보기').replace('화면 체험 중','공통 v0.4.27 · 미리보기')
 .replace(/<script[^>]*>[\s\S]*?<\/script>/g,'').replace(/<div class="hannun-startup".*$/m,'')
 .replace(/href="\.\/data-status.html"/g,'href="#results"')
mkdirSync('.cache',{recursive:true})
writeFileSync('.cache/ev-preview.html',`<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' data:; img-src data:">
<title>충전한눈 · 공통 0.4.27 미리보기</title>
<style>${styles}\n${css}
#map{background:linear-gradient(145deg,#eaf4ef,#d6e7ea)}
#map button{white-space:nowrap;position:absolute;transform:translate(-50%,-50%);padding:7px 10px;border-radius:12px;border:2px solid white;background:#106057;color:white;font-weight:700;box-shadow:0 2px 6px #2343}
#map button[aria-pressed=true]{background:#264db5}
#map::before{content:"가상 위치도 · v0.4.27";position:absolute;left:16px;bottom:18%;color:#315663}
#locateButton,.power-legend,.map-legend,#searchThisArea,.sidebar-footer{display:none!important}
.search-panel .hn-active-filters{max-height:82px;overflow:auto}
@media(max-width:760px){#map button{font-size:11px;padding:5px 6px}#map::before{top:6px;bottom:auto;left:auto;right:12px;font-size:11px}.search-panel .hn-active-filters{background:white;border-radius:12px;padding:4px}}
</style><script type="importmap">${JSON.stringify({imports})}</script><body>${body}
<script type="module">import 'ev/app.js'</script></body></html>`)
