import test from 'node:test';
import assert from 'node:assert/strict';
import {GroupStatus,validateGroup,candidates,applyGroup} from '../public/js/group-status.js';
import {chargerState,filterStations,summarizeStation,DEFAULT_FILTERS} from '../public/js/domain.js';

const now=Date.parse('2026-12-28T00:00:00Z'),iso=offset=>new Date(now+offset).toISOString();
const region={complete:true,statusCoverageAt:iso(-720000)};
const station=id=>({id,regionCode:'11',operatorId:'AB',name:'센터',lat:37.55,lng:127,chargers:[
  {id:'01',status:'3',type:'04',outputKw:100,statusChangedAt:iso(-800000),observedAt:iso(-720000)},
  {id:'02',status:'2',type:'02',outputKw:7,statusChangedAt:iso(-800000),observedAt:iso(-720000)}]});
const a=station('A'),b=station('B');
const body=(rows,seq=2)=>({schemaVersion:1,kind:'group-status',seq,generation:'r',statusCoverageAt:iso(-30000),
  stations:rows.map(s=>({stationId:s.id,regionCode:'11',chargers:s.chargers.map((c,i)=>({
    id:c.id,status:'2',statusChangedAt:i?iso(-800000):iso(-40000),observedAt:i?iso(-720000):iso(-30000)
  }))}))});
const client=fetcher=>new GroupStatus(new URL('https://example.test/api/'),{fetcher,now:()=>now});

test('hidden candidate can become available without mixing power and connector across chargers',async()=>{
  const filters={...DEFAULT_FILTERS,available:true,minPower:50,connector:'combo'};
  const state={visible:[],filters,regions:new Map([['11',region]]),favorites:new Set(),listLimit:60,center:a};
  assert.equal(filterStations([a],state.regions,filters,state.favorites,now).length,0);
  const targets=candidates([a],state,null,false,now);
  assert.equal(targets.length,1);
  const groups=client(async url=>{assert.equal(url.pathname,'/api/status/batch');return Response.json(body(targets))});
  assert.ok(await groups.refresh(targets));
  const fresh=applyGroup(a,groups.entries.get(a.id),region);
  assert.equal(fresh.chargers[1].observedAt,a.chargers[1].observedAt);
  assert.equal(summarizeStation(fresh,region,filters,now).available,1);
  assert.equal(filterStations([fresh],state.regions,filters,state.favorites,now).length,1);
  assert.equal(summarizeStation(fresh,region,filters,now+601000).available,0);
  assert.equal(summarizeStation(fresh,region,{...filters,connector:'ac'},now).available,0);
  assert.equal(a.chargers[0].status,'3');
});
test('preserves newer direct observations and quarantines conflicts',()=>{
  const result=body([a]),entry={...result.stations[0],coverage:result.statusCoverageAt};
  const recent=station('A');recent.chargers[0].observedAt=iso(-1000);
  assert.equal(applyGroup(recent,entry,region).chargers[0].status,'3');
  const conflict=station('A');conflict.chargers[0].statusChangedAt=iso(-40000);
  assert.equal(chargerState(applyGroup(conflict,entry,region).chargers[0],region,now).available,false);
});
test('late answers, mismatched versions, missing IDs, stale coverage and outages cannot overwrite valid data',async()=>{
  let unblock,n=0;
  const api=client(async()=>{n++;if(n===1)return new Promise(resolve=>{unblock=()=>resolve(Response.json(body([a])))});
    if(n===2)return Response.json(body([b]));throw Error('offline')});
  const old=api.refresh([a]);assert.ok(await api.refresh([b]));unblock();assert.equal(await old,false);
  assert.equal(await api.refresh([a]),false);
  assert.deepEqual([...api.entries.keys()],['B']);
  assert.equal(await api.refresh([a]),false);assert.equal(n,3);
  for(const change of [x=>x.seq=-1,x=>x.statusCoverageAt=iso(-601000),x=>x.stations[0].regionCode='41',
    x=>x.stations[0].chargers.pop(),x=>x.stations[0].chargers[0].id='02']){
    const data=body([a]); change(data);assert.throws(()=>validateGroup(data,[a],now));
  }
});
test('prevents mixed response across batches, and allows a disabled preview',async()=>{
  const all=Array.from({length:101},(_,i)=>station(String(i)));
  let seq=1;
  const api=client(async url=>Response.json(body(url.searchParams.get('ids').split(',').map(station),seq++)));
  assert.equal(await api.refresh(all),false);
  assert.equal(api.entries.size,0);
  assert.equal(await new GroupStatus(null).refresh([a]),false);
});
test('never accepts a lower sequence in the same generation even with matching timestamps',async()=>{
  let seq=8;
  const api=client(async()=>Response.json(body([a],seq--)));
  assert.ok(await api.refresh([a]));
  assert.equal(await api.refresh([a]),false);
  assert.equal(api.seq,8);
});
