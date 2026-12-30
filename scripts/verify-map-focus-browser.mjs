// Published mobile focus-mode checks. Uses the CI-only Playwright installation.
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const {chromium}=await import(pathToFileURL(resolve('.cache/ad-browser/node_modules/playwright/index.mjs')));
const base=(process.env.DEPLOYMENT_URL||'https://ev.softm.net/').replace(/^http:\/\/ev\.softm\.net\//,'https://ev.softm.net/');
const out=resolve('verification/map-focus');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
const results=[];

async function state(page,value){
  await page.waitForFunction(expected=>document.querySelector('.service-ui')?.dataset.sheet===expected,value);
}
async function drag(page,selector,deltaY){
  const handle=page.locator(selector);
  const box=await handle.boundingBox();
  assert.ok(box,'drag handle must be visible');
  const x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x,y+deltaY,{steps:6});
  await page.mouse.up();
}

try{
  for(const viewport of [{width:390,height:844},{width:320,height:700}]){
    const context=await browser.newContext({viewport,reducedMotion:'reduce'});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>{if(error.stack?.includes(new URL('js/',base).href))errors.push(error.message);});
    const name=`${viewport.width}x${viewport.height}`;
    try{
      await page.goto(`${base}?region=11&sort=name&lat=37.5665&lng=126.978&z=15`,{waitUntil:'domcontentloaded'});
      await page.locator('.ev-map-pin').first().waitFor({state:'attached',timeout:90000});
      await state(page,'focus');
      await page.locator('.hn-float button').first().waitFor();
      const provider=await page.locator('#map').getAttribute('data-map-provider');
      if(provider==='naver'){
        const typeButton=page.locator('.service-ui [data-action=layers]');
        assert.equal(await typeButton.count(),1);
        // Markers attach while the startup cover is still capturing touches.
        await typeButton.click({trial:true});
        assert.ok(await typeButton.evaluate(button=>{
          const r=button.getBoundingClientRect();
          const share=document.querySelector('.service-ui .hn-share [data-action=share]')?.getBoundingClientRect();
          return share && r.top>=share.bottom && r.right<=innerWidth && r.bottom<=innerHeight &&
            button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }),'지도 유형은 공유 아래에 표시되고 직접 누를 수 있어야 합니다');
        await typeButton.click();
        assert.equal(await typeButton.getAttribute('aria-pressed'),'true');
        await typeButton.click();
        assert.equal(await typeButton.getAttribute('aria-pressed'),'false');
      }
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
      assert.ok(target,'a selectable marker must be visible');
      await page.locator(`.ev-map-pin[data-station-id=${JSON.stringify(target)}]`).click();
      // Overlapping ranked pins first ask which station to open.
      const picker=page.locator('dialog[data-hn-picker][open]');
      const stationDialog=page.locator('#stationDialog[open]');
      await picker.or(stationDialog).waitFor();
      if(await picker.isVisible()){
        const choices=picker.locator('section button');
        const ids=await choices.evaluateAll(rows=>rows.map(row=>row.querySelector('small')?.textContent.split(' · ').at(-1)));
        const index=ids.indexOf(target);
        assert.ok(index>=0,'the overlap picker must include the clicked station');
        await choices.nth(index).click();
        await picker.waitFor({state:'hidden'});
      }
      await stationDialog.waitFor();
      const detail=page.locator('.hn-detail[open]');
      await detail.waitFor();
      await page.waitForFunction(id=>{
        const pin=document.querySelector('.ev-map-pin.is-selected');
        return pin?.dataset.stationId===id&&!pin.querySelector('.ev-map-pin-label').hidden;
      },target);
      const expand=detail.locator('.hn-expand');
      for(const value of ['true','false']){
        await expand.click();
        assert.equal(await expand.getAttribute('aria-expanded'),value);
      }
      await detail.locator('.hn-close').click();
      await page.locator('#stationDialog[open]').waitFor({state:'hidden'});
      assert.equal(await page.locator('.ev-map-pin.is-selected').getAttribute('data-station-id'),target);
      await page.locator('.hn-float button').first().click();
      await state(page,'split');
      await drag(page,'.hn-grip',-155);
      await state(page,'list');
      assert.ok(await page.locator('.hn-panel').evaluate(e=>e.clientHeight)>viewport.height*.60);
      await page.locator('.hn-list .hn-row').first().click();
      await detail.waitFor();
      assert.equal(await page.evaluate(()=>window.hannunMapHost.handleBack()),true);
      await page.locator('#stationDialog[open]').waitFor({state:'hidden'});
      await page.locator('.hn-grip').press('Home');
      await state(page,'focus');
      await page.locator('.hn-toggle').click();
      await page.locator('.hn-menu button').filter({hasText:'검색 조건'}).click();
      const panel=page.locator('.service-filters[open]');
      const region=panel.getByRole('combobox',{name:'시도·검색 범위',exact:true});
      const district=panel.getByRole('combobox',{name:'시군구',exact:true});
      await region.waitFor();
      await district.waitFor();
      assert.equal(await region.inputValue(),await panel.locator('#regionSelect').inputValue());
      const field=panel.getByRole('searchbox',{name:'검색어',exact:true});
      await field.waitFor();
      const [r,q,submit]=await Promise.all([region.boundingBox(),field.boundingBox(),panel.locator(':scope > button:last-child').boundingBox()]);
      assert.ok(r && q && submit && r.y+r.height<=q.y && q.y+q.height<=submit.y);
      assert.ok(submit.y+submit.height<=viewport.height+1,'submit must stay on screen');
      await panel.getByRole('button',{name:'주소·음성 검색',exact:true}).waitFor();
      const apply=panel.locator(':scope > button:last-child');
      assert.match(await apply.innerText(),/조회/);
      await apply.click();
      await panel.waitFor({state:'hidden'});
      await state(page,'focus');

      await page.screenshot({path:resolve(out,`map-focus-${name}.png`),fullPage:true});
      // A cold list link used to detach the station container before the
      // first render, leaving both the map and list empty on mobile.
      await page.goto(`${base}?mode=list&listView=compact&region=11&lat=37.5665&lng=126.978&z=15`,{waitUntil:'domcontentloaded'});
      await page.locator('.service-ui[data-mode="list"][data-view="compact"] .station-card').first().waitFor({state:'attached',timeout:90000});
      assert.equal(await page.locator('#regionSelect').inputValue(),'11');
      const chips=page.locator('.hn-active-filters button[aria-label]');
      assert.ok(await chips.count()>0);
      await page.locator('.hn-discovery-reset').evaluate(button=>button.click());
      await page.waitForFunction(()=>document.getElementById('regionSelect').value==='auto');
      assert.equal(await page.locator('#districtSelect').inputValue(),'');
      // Region reset returns to the viewport. Its boundary is an active
      // condition until the user clears the whole summary.
      const area=page.getByRole('button',{name:'지도 영역 조건 해제',exact:true});
      await area.waitFor({state:'visible'});
      assert.equal(await chips.count(),1);
      const reset=page.locator('.hn-active-filters > .hn-reset-filters:first-child');
      assert.equal((await reset.innerText()).trim(),'↻ 조건 초기화');
      await reset.click();
      await page.waitForFunction(()=>document.getElementById('regionSelect').value==='all');
      assert.equal(await page.locator('#districtSelect').inputValue(),'');
      assert.equal(await chips.count(),0);
      assert.ok(await page.locator('.hn-active-filters').isHidden());
      await page.locator('.service-ui[data-mode="list"][data-view="compact"] .station-card').first().waitFor({state:'attached',timeout:90000});
      assert.deepEqual(errors,[]);
      results.push({viewport,provider,pass:true});
    }catch(error){
      await page.screenshot({path:resolve(out,`failure-${name}.png`),fullPage:true}).catch(()=>{});
      throw error;
    }finally{
      await context.close();
    }
  }
  await writeFile(resolve(out,'result.json'),JSON.stringify({pass:true,results},null,2));
  console.log(JSON.stringify({pass:true,results}));
}finally{
  await browser.close();
}
