// Published real-data UI checks. Uses the same CI-only browser as the ad checks.
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=await import(pathToFileURL(resolve('.cache/ad-browser/node_modules/playwright/index.mjs')));
const base=(process.env.DEPLOYMENT_URL||'https://ev.softm.net/').replace(/^http:\/\/ev\.softm\.net\//,'https://ev.softm.net/');
const out=resolve('verification/markers');await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true}),results=[];
try {
 for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:320,height:844}]){
  const context=await browser.newContext({viewport,reducedMotion:'reduce'}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>{if(e.stack?.includes(new URL('js/',base).href))errors.push(e.message);});
  const name=`${viewport.width}x${viewport.height}`;
  try {
   await page.goto(`${base}?region=11&sort=name&lat=37.5665&lng=126.978&z=13`,{waitUntil:'domcontentloaded'});
   await page.locator('.ev-map-pin').first().waitFor({state:'attached',timeout:90000});
   const stages=[];
   for(let zoom=13;zoom<=18;zoom++){
    if(zoom>13)await page.getByRole('button',{name:'지도 확대',exact:true}).click();
    const scale=zoom<14?'dot':zoom<16?'pin':zoom<18?'name':'detail';
    await page.waitForFunction(s=>document.querySelector('#map')?.dataset.markerScale===s,scale);
    // At street level all in-frame stations can be in the top five.
    // Both styles use the same anchor, count and label contract from zoom 16.
    const selector=zoom>=16?'.ev-map-pin:not(.is-selected)':'.ev-map-pin:not(.is-ranked):not(.is-selected)';
    await page.waitForFunction(selector=>[...document.querySelectorAll(selector)].some(p=>{const b=p.getBoundingClientRect(),m=document.querySelector('#map').getBoundingClientRect();return b.left>m.left+30&&b.right<m.right-30&&b.top>m.top+30&&b.bottom<m.bottom-30;}),selector);
    const state=await page.evaluate(selector=>{
     const bounds=document.querySelector('#map').getBoundingClientRect();
     const pins=[...document.querySelectorAll(selector)].sort((a,b)=>Number(a.classList.contains('is-ranked'))-Number(b.classList.contains('is-ranked')));
     const pin=pins.find(p=>{const b=p.getBoundingClientRect();return b.left>bounds.left+30&&b.right<bounds.right-30&&b.top>bounds.top+30&&b.bottom<bounds.bottom-30;});
     // Ranked pins wrap the status glyph in a face. Never count the nested
     // access-lock glyph as the station status icon.
     const ranked=pin.classList.contains('is-ranked');
     const symbol=pin.querySelector(ranked ? ':scope > .hn-rank-face > svg' : ':scope > svg');
     if(!symbol)throw new Error('Missing station status icon on '+(ranked?'ranked':'ordinary')+' pin');
     const box=pin.getBoundingClientRect(),anchor=pin.closest('.ev-map-marker').getBoundingClientRect();
     return {ranked,badge:pin.querySelector('.ev-map-pin-rank')?.textContent,dense:document.querySelector('#map').classList.contains('ev-map-dense'),count:document.querySelectorAll('.ev-map-pin').length,width:box.width,height:box.height,anchorX:Math.abs((box.left+box.width/2)-(anchor.left+anchor.width/2)),anchorY:Math.abs((document.querySelector('#map').dataset.markerScale==='dot'?box.top+box.height/2:box.bottom+6)-anchor.bottom),countVisible:getComputedStyle(pin.querySelector('.ev-map-pin-count')).display!=='none',symbolVisible:getComputedStyle(symbol).display!=='none' && symbol.getClientRects().length>0,overflow:document.documentElement.scrollWidth>innerWidth};
    },selector);
    if(state.ranked){assert.ok(zoom>=16);assert.match(state.badge,/^[1-5]위$/);}
    assert.ok(state.count<=800);assert.ok(state.anchorX<1&&state.anchorY<1,'scale preserves the geographic anchor');assert.equal(state.overflow,false);
    assert.equal(state.countVisible,zoom>=16 || (zoom>=14 && !state.dense));assert.equal(state.symbolVisible,true);
    if(zoom===13)assert.equal(state.width,24);
    if(scale==='pin' && state.dense)assert.equal(state.width,26);
    else if(scale==='pin')assert.ok(state.width>=48 && state.width<=130,'compact status and counts');
    if(zoom>=16){
     // Dense maps can use shorter labels to avoid overlapping controls or pins.
     const levels=await (await page.waitForFunction(()=>{
      const visible=[...document.querySelectorAll('.ev-map-pin-label:not([hidden])')].filter(n=>n.getClientRects().length);
      return visible.length && visible.map(n=>Number(n.dataset.labelLevel));
     })).jsonValue();
     assert.ok(levels.every(l=>Number.isInteger(l)&&l>=0&&l<=(zoom>=18?2:1)));
     state.labelLevels=[...new Set(levels)];
    }
    stages.push({zoom,scale,...state});
    if([13,14,16,18].includes(zoom))await page.screenshot({path:resolve(out,`zoom-${zoom}-${name}.png`)});
   }
   // The ordinary marker button still selects the same station in map/list/detail.
   const target=await (await page.waitForFunction(()=>{
       const map=document.querySelector('#map').getBoundingClientRect();
       const points=[...document.querySelectorAll('.ev-map-pin')].map(pin=>{
         const b=pin.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
         if(b.left<map.left+5||b.right>map.right-5||b.top<map.top+5||b.bottom>map.bottom-5||
           document.elementFromPoint(x,y)?.closest('.ev-map-pin')!==pin)return null;
         return {id:pin.dataset.stationId,d:Math.hypot(x-map.left-map.width/2,y-map.top-map.height/2)};
       }).filter(Boolean);
       return points.sort((a,b)=>a.d-b.d)[0]?.id;
      })).jsonValue();
      assert.ok(target);await page.locator(`.ev-map-pin[data-station-id=${JSON.stringify(target)}]`).click();
   const picker=page.locator('dialog[data-hn-picker][open]');
   if(await picker.count()){
     const option=picker.locator('section button').filter({has:page.getByText(target,{exact:false})});
     await option.click();
   }
   await page.locator('#stationDialog[open]').waitFor();
   assert.equal(await page.locator('.ev-map-pin.is-selected').getAttribute('data-station-id'),target);
   assert.equal(await page.locator('.station-card.selected').getAttribute('data-station-id'),target);
   // In isolation, the same production marker must show the full expected
   // content at each zoom, irrespective of nearby stations or their status.
   const station=await page.locator('.ev-map-pin.is-selected .ev-map-label-title').textContent();
   assert.ok(station.trim());
   const sparse=new URL(base);
   sparse.search=new URLSearchParams({region:'11',sort:'name',q:station,lat:'37.5665',lng:'126.978',z:'16'});
   await page.goto(sparse.href,{waitUntil:'domcontentloaded'});
   await page.locator('.ev-map-pin').first().waitFor({state:'attached',timeout:90000});
   if(await page.locator('.service-ui').getAttribute('data-mode')==='list'){
    await page.locator('.hn-segment [data-mode=map]').click();
   }
   if(viewport.width<761)await page.locator('.hn-grip').press('Home');
   for(const zoom of [16,17,18]){
    if(zoom>16)await page.getByRole('button',{name:'지도 확대',exact:true}).click();
    await page.waitForFunction(({level,id})=>{
     const pin=document.querySelector('.ev-map-pin[data-station-id="'+CSS.escape(id)+'"]');
     const label=pin?.querySelector('.ev-map-pin-label');
     const line=label?.querySelector(level==='2'?'.ev-map-label-detail':'.ev-map-label-context');
     return label && !label.hidden && label.dataset.labelLevel===level && line?.getClientRects().length>0;
    },{id:target,level:zoom===18?'2':'1'});
   }
   assert.deepEqual(errors,[]);results.push({viewport,pass:true,stages});
  }catch(error){await page.screenshot({path:resolve(out,`failure-${name}.png`)}).catch(()=>{});throw error;}
  finally{await context.close();}
 }
 await writeFile(resolve(out,'result.json'),JSON.stringify({pass:true,results},null,2));console.log(JSON.stringify({pass:true,results}));
}finally{await browser.close();}
