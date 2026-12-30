// Bundle the same checked-in modules as production, without copying credentials.
import {readFileSync as read,writeFileSync,mkdirSync} from 'node:fs'
import {posix} from 'node:path'
import assert from 'node:assert/strict'
const load=p=>read(p,'utf8')
const live=process.argv.includes('--live')
const imports={}
const data=js=>'data:text/javascript;base64,'+Buffer.from(js).toString('base64')
function bundle(path) {
  // Source files are immutable for this preview; production cache versions are URL-only.
  path=path.replace(/\?v=[a-f\d]+$/i,'')
  const name='ev/'+path
  if(Object.hasOwn(imports,name))return name
  assert.ok(/^(js|vendor)\/[\w./-]+\.m?js$/.test(path) && !path.includes('..'), 'Invalid preview module: '+path)
  imports[name]=''
  let code=load('public/'+path)
  if(path==='js/app.js'){
    code=code.replace('await initialGeolocation();','')
      .replaceAll('evchargingstation:favorites:v1','evchargingstation:preview-favorites:v1')
    if(live){
      imports['ev/live']=data(load('preview/live.mjs'))
      code="import {monitor} from 'ev/live'\n"+code.replace('const adManager =','const showSource=monitor(liveStatus);\nconst adManager =')
        .replace('state.manifest = manifest;', 'state.manifest = manifest; showSource(manifest);')
        .replace('state.center, DEFAULT_BROWSE_ZOOM);','state.center, 17);')
      assert.ok(code.includes('showSource(manifest)'))
    }else{
      code=code.replace('new URLSearchParams(location.search)',"new URLSearchParams('demo=1')")
        .replace('await initializeMap();',()=>load('preview/schematic.js'))
      assert.ok(code.includes('previewPoint'))
    }
    assert.ok(!code.includes('await initialGeolocation();'))
  }
  code=code.replace(/(\bfrom\s*|\bimport\s*(?:\(\s*)?)(['"])(\.\.?\/[^'"]+)\2/g,
    (_,prefix,q,rel)=>prefix+q+bundle(posix.join(posix.dirname(path),rel))+q)
  imports[name]=data(code)
  return name
}
bundle('js/app.js')
const index=load('public/index.html')
const styles=Array.from(index.matchAll(/<link\b[^>]*href="\.\/([\w./-]+\.css)(?:\?[^"]*)?"/g),m=>load('public/'+m[1]).replace(/@font-face\s*\{[^}]*\}/g,'' )).join('\n')
assert.ok(styles.length)
const body=load('public/index.html').split('<body>')[1].split('</body>')[0]
 .replace('./icon-192.png?v=20261030','data:image/png;base64,'+read('public/icon-192.png').toString('base64'))
 .replaceAll('href="./"','href="#results"').replace('체험 종료','결과 보기').replace('화면 체험 중','충전한눈 · 미리보기')
 .replace(/<script[^>]*>[\s\S]*?<\/script>/g,'').replace(/<div class="hannun-startup".*$/m,'')
 .replace(/href="\.\/data-status.html"/g,'href="#results"')
mkdirSync('.cache',{recursive:true})
const production='https://softm.github.io/evchargingstation-worker/'
const setup=live?'<script>'+load('public/config.js')+`
window.EV_CONFIG={...window.EV_CONFIG,dataBaseUrl:'${production}data/',statusApiBaseUrl:['https://127.0.0.1:4187','https://localhost:4187'].includes(location.origin)?'/api':window.EV_CONFIG.statusApiBaseUrl,naverMapClientId:location.protocol==='file:'?'':window.EV_CONFIG.naverMapClientId}
</script>`:''
const remote=live?' https://unpkg.com https://*.naver.com https://*.pstatic.net https://*.naver.net':''
writeFileSync(live?'.cache/ev-map-preview.html':'.cache/ev-preview.html',`<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${live?'upgrade-insecure-requests; ':''}default-src 'none'; style-src 'unsafe-inline'${remote}; script-src 'unsafe-inline' data:${remote}; img-src data: blob:${remote} https://tile.openstreetmap.org; connect-src 'self' https://softm.github.io https://ev.softm.net https://evchargingstation-status.softm.workers.dev${remote}">
<title>충전한눈 · 지도 미리보기</title>
<style>${styles}
.ev-preview-state{border-radius:10px;padding:6px 10px;font:600 12px/1.45 system-ui;background:#e6f3ed;color:#174438}
.search-panel .hn-active-filters{background:white;max-height:82px;overflow:auto}
${live?'':`
#map{background:linear-gradient(145deg,#eaf4ef,#d6e7ea)}
#map button{white-space:nowrap;position:absolute;transform:translate(-50%,-50%);padding:7px 10px;border-radius:12px;border:2px solid white;background:#106057;color:white;font-weight:700;box-shadow:0 2px 6px #2343}
#map button[aria-pressed=true]{background:#264db5}
#map::before{content:"가상 위치도";position:absolute;left:16px;bottom:18%;color:#315663}
#locateButton,.power-legend,.map-legend,#searchThisArea,.sidebar-footer{display:none!important}
.search-panel .hn-active-filters{max-height:82px;overflow:auto}
@media(max-width:760px){#map button{font-size:11px;padding:5px 6px}#map::before{top:6px;bottom:auto;left:auto;right:12px;font-size:11px}.search-panel .hn-active-filters{background:white;border-radius:12px;padding:4px}}
`}
</style>${setup}<script type="importmap">${JSON.stringify({imports})}</script><body>${body}
<script type="module">import 'ev/js/app.js'</script></body></html>`)
