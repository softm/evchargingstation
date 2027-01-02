import test from 'node:test';
import assert from 'node:assert/strict';
import {DataClient,minuteManifest} from '../public/js/data.js';
import {summarizeStation} from '../public/js/domain.js';
import {buildMarkerModels,markerHtml} from '../public/js/map.js';

const dataBaseUrl='https://softm.github.io/evchargingstation-worker/data/';
const client = () => {
  globalThis.location = new URL('https://ev.softm.net/');
  return new DataClient({dataBaseUrl});
};
const now=Date.now();
function snapshot(release, age=0) {
  const stamp=new Date(now-age*1000).toISOString();
  release='20270102T120425-'+Buffer.from(release).toString('hex').slice(0,10).padEnd(10,'0');
  return {registryRelease:release,freshnessThresholdSeconds:600,totalStations:1,totalChargers:1,
    schemaVersion:1,mode:'snapshot',generatedAt:stamp,statusCoverageAt:stamp,
    regions:[{code:'11',stationCount:1,chargerCount:1,path:'releases/'+release+'/regions/11.json.gz'}]};
}

test('30 distinct minute URLs, one request for overlapping refreshes and no reuse of cached manifest URL', async t=>{
  const c=client();
  assert.equal(new Set(Array.from({length:30},(_,i)=>minuteManifest(i*60000))).size,30);
  assert.equal(minuteManifest(0),minuteManifest(1800000));
  const visits=[];
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    visits.push(url.href);
    assert.equal(opts.cache,'no-store');
    return Response.json(snapshot('first'));
  });
  await Promise.all([c.manifest(),c.manifest()]);
  assert.equal(visits.length,1);
  assert.match(visits[0],/data\/manifest-\d+\.json$/);
});

test('missing, invalid, stale or regressing aliases fall back without falsely refreshing coverage',async()=>{
  const c=client();
  const old=snapshot('old',720), fresh=snapshot('latest',50);
  for (const value of [null,old,{...old,regions:[]},snapshot('future',-300)]) {
    c.request=async path=>{
      if(path==='manifest.json')return fresh;
      if(!value)throw Error('404');
      return value;
    };
    assert.equal((await c.manifest()).statusCoverageAt,fresh.statusCoverageAt);
  }
  c.request=async()=>old;
  assert.equal((await c.manifest()).regions[0].path,fresh.regions[0].path);
  c.request=async()=>{throw Error('offline')};
  await assert.rejects(c.manifest(),/offline/);
  const cold=client();
  cold.request=async()=>old;
  const stale=await cold.manifest();
  assert.equal(summarizeStation({chargers:[{status:'2'}]},stale).markerStatus,'unknown');
});

test('same region ID replaces an expired release and reuses unchanged gzip',async()=>{
  const c=client();
  let current=snapshot('a',720), downloads=0;
  c.request=async path=>{
    if(path.includes('manifest'))return current;
    downloads++;
    return {mode:'snapshot',regionCode:'11',complete:true,statusCoverageAt:current.statusCoverageAt,
      stations:[{id:'001',lat:37,lng:127,chargers:[{id:'01',status:'2',outputKw:100}]}]};
  };
  const render=async()=>{
    const region=await c.region((await c.manifest()).regions[0]);
    assert.equal(region.sourcePath,current.regions[0].path);
    const station=region.stations[0];
    return markerHtml(buildMarkerModels([station],{summaries:new Map([[station.id,summarizeStation(station,region)]])})[0]);
  };
  assert.match(await render(),/미확인/);
  current=snapshot('b',45);
  assert.match(await render(),/1기 충전 대기/);
  assert.match(await render(),/100kW/);
  assert.equal(downloads,2);
});

test('expired edge on both current and fixed URLs can recover the new immutable region',async t=>{
  const c=client(), old=snapshot('old',664), good=snapshot('new',173);
  t.mock.method(Date,'now',()=>now);
  const visits=[];
  c.request=async path=>{
    visits.push(path);
    if(path===minuteManifest(now+900000))return good;
    if(path===good.regions[0].path)return {mode:'snapshot',regionCode:'11',statusCoverageAt:good.statusCoverageAt,
      complete:true,stations:[{id:'S',chargers:[{id:'01',status:'2'}]}]};
    return old;
  };
  const m=await c.manifest();
  assert.equal(m.statusCoverageAt,good.statusCoverageAt);
  assert.equal(visits.length,3);
  const region=await c.region(m.regions[0]);
  assert.equal(summarizeStation(region.stations[0],region).markerStatus,'available');
});

test('refresh before expiry without extending old observations or rolling back',async t=>{
  t.mock.method(Date,'now',()=>now);
  const c=client(), stale=snapshot('old',550), current=snapshot('new',160);
  c.request=async p=>p==='manifest.json'?current:stale;
  assert.equal((await c.manifest()).statusCoverageAt,current.statusCoverageAt);
  c.request=async()=>stale;
  assert.equal((await c.manifest()).statusCoverageAt,current.statusCoverageAt);
  const expired=snapshot('old',650), cold=client();
  cold.request=async p=>p===minuteManifest(now+900000)?snapshot('future',-180):expired;
  assert.equal((await cold.manifest()).statusCoverageAt,expired.statusCoverageAt);
  const offline=client(); let attempts=0;
  offline.request=async()=>{attempts++;throw Error('offline')};
  await assert.rejects(offline.manifest(),/offline/);
  assert.equal(attempts,3);
});

test('#1629: use the verified alternate before the next minute poll, even with a 738s canonical cache hit',async t=>{
  const at=Date.parse('2027-01-02T12:05:52.030Z');
  t.mock.method(Date,'now',()=>at);
  const c=client(), hits=[];
  const release='20270102T120425-abc1234567';
  function build(id, stamp) {
    return {schemaVersion:1,mode:'snapshot',generatedAt:stamp,statusCoverageAt:stamp,
      registryRelease:id,freshnessThresholdSeconds:600,totalStations:1,totalChargers:1,
      regions:[{code:'11',path:'releases/'+id+'/regions/11.json.gz',stationCount:1,chargerCount:1}]};
  }
  const newest=build(release,'2027-01-02T12:03:52Z');
  const primary=build('20270102T115755-123456abcd','2027-01-02T11:57:55Z');
  const expired=build('20270102T115334-1111111111',new Date(at-738028).toISOString());
  c.request=async path=>{
    hits.push(path);
    if(path==='manifest.json')return expired;
    if(path===minuteManifest(at))return primary;
    if(path===minuteManifest(at+900000))return newest;
    throw Error('unexpected path');
  };
  const entry=(await c.manifest()).regions[0];
  assert.equal(entry.path,newest.regions[0].path);
  assert.equal(hits.length,3);
  const data={regionCode:'11',mode:'snapshot',complete:true,statusCoverageAt:newest.statusCoverageAt,
    stations:[{id:'S',chargers:[{id:'01',status:'2'}]}]};
  for(const changed of [{complete:false},{statusCoverageAt:expired.statusCoverageAt},{stations:[]}]){
    c.request=async()=>({...data,...changed});
    await assert.rejects(c.region(entry));
  }
  c.request=async()=>data;
  const region=await c.region(entry);
  assert.equal(summarizeStation(region.stations[0],region,undefined,at).markerStatus,'available');
});

test('both first paths unavailable, third path remains usable and rejects mixed releases',async t=>{
  t.mock.method(Date,'now',()=>now);
  const c=client(), good=snapshot('good',125);
  c.request=async p=>{if(p===minuteManifest(now+900000))return good;throw Error('offline')};
  assert.equal((await c.manifest()).statusCoverageAt,good.statusCoverageAt);
  c.request=async()=>({...snapshot('unrelated',5),registryRelease:'20270102T120425-abc1234567'});
  await assert.rejects(c.manifest());
});
