// No mock station responses or browser credentials.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {validateLiveStatus} from '../public/js/live-status.js'
const root='https://localhost:4187'
const endpoint=root+'/api/status?stationId=SE000014&region=11'
let status=await fetch(endpoint),data=await status.json()
if(data.code==='NETWORK_ERROR'){
  await new Promise(resolve=>setTimeout(resolve,61000))
  status=await fetch(endpoint)
  data=await status.json()
}
if(status.ok){
  validateLiveStatus(data,{id:'SE000014',regionCode:'11'})
  console.log('Seoul station live response',data.observedAt,data.chargers.length)
}else console.log('Station check',status.status,data.code)
const browser=await chromium.launch({channel:'chrome',args:['--ignore-certificate-errors-spki-list='+process.env.PREVIEW_SPKI]})
let passed=status.ok
try{
  for(const width of [1360,390]){
    const page=await browser.newPage({viewport:{width,height:860},locale:'ko-KR'})
    let auth=false,tiles=0
    const diagnostics=new Set()
    page.on('requestfailed',r=>diagnostics.add(new URL(r.url()).hostname+' '+r.failure()?.errorText))
    page.on('response',r=>{
      const u=new URL(r.url())
      if(!r.ok()){diagnostics.add(u.hostname+' '+r.status());return}
      if(u.hostname==='oapi.map.naver.com'&&u.pathname==='/v3/auth')auth=true
      if(['nrbe.map.naver.net','nrbe.pstatic.net'].includes(u.hostname)&&r.request().resourceType()==='image')tiles++
    })
    await page.goto(root,{waitUntil:'domcontentloaded'})
    await page.waitForSelector('.ev-map-pin',{timeout:60000})
    const loaded=await page.waitForFunction(()=>{
      const map=document.querySelector('#map'),rect=map.getBoundingClientRect()
      const tiles=[...map.querySelectorAll('img')].filter(n=>n.complete&&n.naturalWidth>=200&&
        ['nrbe.map.naver.net','nrbe.pstatic.net'].includes(new URL(n.src,location.href).hostname))
        .map(n=>n.getBoundingClientRect())
      const points=[.06,.25,.5,.75,.94]
      return rect.width>100&&rect.height>100&&points.every(x=>points.every(y=>{
        const px=rect.left+rect.width*x,py=rect.top+rect.height*y
        return tiles.some(b=>b.left<=px&&b.right>=px&&b.top<=py&&b.bottom>=py)
      }))
    },null,{timeout:35000}).catch(()=>null)
    const provider=await page.locator('#map').getAttribute('data-map-provider')
    const count=await page.locator('.ev-map-pin').count()
    console.log(width,provider,'auth',auth,'tiles',tiles,'markers',count)
    await page.screenshot({path:'.cache/screen-'+width+'.png'})
    if(provider!=='naver'||!auth||!tiles||!loaded){
      console.log('Map diagnostics',Array.from(diagnostics),await page.locator('#map img').evaluateAll(ns=>Array.from(new Set(ns.map(n=>new URL(n.src,location.href).hostname+' '+n.naturalWidth)))))
      passed=false
    }
    const live=page.waitForResponse(r=>r.url().startsWith(root+'/api/status?'),{timeout:30000})
    await page.locator('.station-name[data-id="SE000014"]').first().evaluate(el=>el.click())
    const response=await live
    const result=await response.json()
    if(!response.ok()){console.log('Detail status',result.code);passed=false}
    else {
      const query=new URL(response.url()).searchParams
      validateLiveStatus(result,{id:query.get('stationId'),regionCode:query.get('region')})
      await page.locator('#stationDialog[open]').getByText(/직접 조회로 확인/).waitFor()
      console.log(width,'detail status rendered',result.chargers.length)
      await page.screenshot({path:'.cache/screen-detail-'+width+'.png'})
    }
    await page.close()
  }
}finally{await browser.close()}
assert.ok(passed,'Check authentication, map tiles and status API separately')
