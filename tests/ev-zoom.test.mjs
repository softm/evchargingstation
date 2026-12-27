import test from 'node:test';
import assert from 'node:assert/strict';
import {createViewportGate,selectMarkerModels} from '../public/js/map.js';

test('SDK zoom after a preserved focus refreshes once without a wheel event', () => {
  const gate = createViewportGate();
  gate.preserve();
  gate.expectZoom(16);
  gate.observeZoom(16);
  assert.equal(gate.consumeChange(), null);
  gate.observeZoom(15);
  gate.observeZoom(13);
  assert.equal(gate.consumeChange(), 'user');
  gate.observeZoom(13);
  assert.equal(gate.consumeChange(), null);
  gate.observeZoom(16);
  assert.equal(gate.consumeChange(), 'user');
});

test('internal fit, resize and manual zoom keep separate intent', () => {
  const gate = createViewportGate();
  gate.expectZoom(15);
  gate.preserve();
  gate.expectZoom(12);
  gate.observeZoom(12);
  gate.resize();
  assert.equal(gate.consumeChange(), null);
  gate.userChange();
  gate.observeZoom(13);
  assert.equal(gate.consumeChange(), 'user');
});

test('wide Seoul area includes distant cells, zoom-in uses new bounds and ranks', () => {
  const rows = Array.from({length:31988}, (_,i)=>({
    id:String(i), lat:i<31985?37.4:37.8, lng:i<31985?126.8:127.3
  }));
  const wide = selectMarkerModels(rows,{south:37,north:38,west:126,east:128},{limit:380,selectedId:'900'});
  assert.equal(wide.visibleCount,31988);
  assert.equal(wide.models.length,380);
  assert.deepEqual(wide.models.slice(0,5).map(m=>m.rank),[1,2,3,4,5]);
  assert.ok(wide.models.some(m=>m.id==='900' && m.selected));
  assert.ok(wide.models.some(m=>m.number===31986));
  const small = selectMarkerModels(rows,{south:37.7,north:37.9,west:127.2,east:127.4});
  assert.deepEqual(small.models.map(m=>m.id),['31985','31986','31987']);
});

test('manual region and nationwide queries do not shrink on user navigation', async () => {
  const {usesViewport}=await import('../public/js/map.js');
  assert.equal(usesViewport('auto'),true);
  for (const name of ['all','11','41']) assert.equal(usesViewport(name),false);
});
test('the common viewport controller commits only the last settled gesture',async()=>{
  const {createViewportResearch}=await import('../public/vendor/hannun-map/controller.mjs');
  const queue=new Map(), results=[];
  let serial=0,zoom=10;
  const clock={clearTimeout:id=>queue.delete(id),setTimeout:(f,delay)=>{
    assert.equal(delay,400);queue.set(++serial,f);return serial;
  }};
  const gate=createViewportGate();
  gate.expectZoom(zoom);
  const search=createViewportResearch({enabled:()=>true,prepare(){},delay:400,
    search(){if(gate.consumeChange()==='user') results.push(zoom)}},clock);
  for(zoom of [11,12,13,14,15,14,13,12,13,14]) {
    gate.observeZoom(zoom);
    search.drag();search.idle();
  }
  assert.equal(queue.size,1);
  [...queue.values()][0]();
  assert.deepEqual(results,[14]);
});

test('research can narrow an explicit region, and returning to the original filter clears the area',async()=>{
  const {usesViewport}=await import('../public/js/map.js');
  for(const scope of ['11','41','all']){
    assert.equal(usesViewport(scope,false),false);
    assert.equal(usesViewport(scope,true),true);
    assert.equal(usesViewport(scope),false);
  }
  assert.equal(usesViewport('auto',false),true);
});
