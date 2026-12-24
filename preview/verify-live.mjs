// No mock station responses or browser credentials.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {validateLiveStatus} from '../public/js/live-status.js'
const root='http://localhost:4187'
const status=await fetch(root+'/api/status?stationId=SZBA0017&region=11')
const data=await status.json()
if(status.ok){
  validateLiveStatus(data,{id:'SZBA0017',regionCode:'11'})
  console.log('Seoul station live response',data.observedAt,data.chargers.length)
}else console.log('Station check',status.status,data.code)
const browser=await chromium.launch({channel:'chrome'})
let passed=status.ok
try{
  for(const width of [1360,390]){
    const page=await browser.newPage({viewport:{width,height:860},locale:'ko-KR'})
    let auth=false,tiles=0
    page.on('response',r=>{
      const u=new URL(r.url())
      if(!r.ok())return
      if(u.hostname==='oapi.map.naver.com'&&u.pathname==='/v3/auth')auth=true
      if(u.hostname.endsWith('.map.naver.net')&&r.request().resourceType()==='image'&&!u.pathname.includes('style'))tiles++
    })
    await page.goto(root,{waitUntil:'domcontentloaded'})
    await page.waitForSelector('.ev-map-pin',{timeout:60000})
    await page.waitForFunction(()=>[...document.querySelectorAll('#map img')].some(n=>n.naturalWidth>=200&&n.src.includes('.map.naver.net/')),null,{timeout:15000}).catch(()=>{})
    const provider=await page.locator('#map').getAttribute('data-map-provider')
    const count=await page.locator('.ev-map-pin').count()
    console.log(width,provider,'auth',auth,'tiles',tiles,'markers',count)
    await page.screenshot({path:'.cache/screen-'+width+'.png'})
    if(provider!=='naver'||!auth||!tiles)passed=false
    const live=page.waitForResponse(r=>r.url().startsWith(root+'/api/status?'),{timeout:30000})
    await page.locator('.station-name').first().evaluate(el=>el.click())
    const response=await live
    const result=await response.json()
    if(!response.ok){console.log('Detail status',result.code);passed=false}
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
