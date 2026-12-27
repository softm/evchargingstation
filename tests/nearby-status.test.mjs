import test from 'node:test';
import assert from 'node:assert/strict';
import {nearestStale,checkNearby} from '../public/js/nearby-status.js';
import {filterStations,summarizeStation} from '../public/js/domain.js';
import {LiveStatusClient} from '../public/js/live-status.js';
const now = Date.parse('2026-12-27T04:00:00Z');
const stamp = new Date(now).toISOString();
const state = {filters:{available:true,connector:'combo',minPower:50},regions:new Map(),center:{lat:37,lng:127}};
const stations = [5,2,4,1,3].map(n=>({id:'T'+n,regionCode:'11',lat:37+n/100,lng:127,
  chargers:[{id:'01',type:'04',outputKw:100,status:'2',observedAt:new Date(now-601000).toISOString()}]}));
test('stale inventory → nearest three → verified waiting only, including shared detail cache',async()=>{
  globalThis.location={href:'https://example.org/'};
  let hits=0;
  const client=new LiveStatusClient({statusApiBaseUrl:'/api'},{now:()=>now,fetcher:async url=>{
    const stationId=url.searchParams.get('stationId');
    return Response.json({schemaVersion:1,kind:'station-status',stationId,regionCode:'11',complete:true,observedAt:stamp,
      chargers:[{id:'01',observedAt:stamp,status:['2','3','6'][hits++]}]});
  }});
  const visible=rows=>filterStations(rows,state.regions,state.filters,new Set(),now).map(s=>s.id);
  assert.deepEqual(visible(stations),[]);
  const rows=nearestStale(stations,state,client,now,600);
  assert.deepEqual(rows.map(s=>s.id),['T1','T2','T3']);
  await checkNearby(rows,client,()=>true);
  await client.refresh(rows[0]);
  assert.equal(hits,3);
  const updated=stations.map(s=>client.apply(s));
  assert.deepEqual(visible(updated),['T1']);
  assert.equal(summarizeStation(client.apply(rows[0]),{},state.filters,now).available,1);
  assert.deepEqual(nearestStale(updated,state,client,now,600).map(s=>s.id),['T4','T5']);
});
test('exclude other connectors, fresh stations, cooldown and outside filter',()=>{
  const charger=stations[0].chargers[0];
  const rows=[{...stations[0],chargers:[{...charger,observedAt:stamp},{...charger,type:'02'}]},stations[1]];
  assert.deepEqual(nearestStale(rows,state,{state:id=>id==='T2'?{retryAt:now+1}:{}},now,600),[]);
});
test('stop on upstream failure or changed view',async()=>{
  let calls=0;
  const client={refresh:async()=>{calls++;return {error:'limit'}}};
  await checkNearby(stations,client,()=>false);
  assert.equal(calls,0);
  assert.equal((await checkNearby(stations,client,()=>true)).error,'limit');
  assert.equal(calls,1);
});
