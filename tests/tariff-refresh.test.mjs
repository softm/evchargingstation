import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeRates,publishedRates,TariffRefresh,referenceVersion} from '../public/js/tariff-refresh.js';
import {stationPrices} from '../public/js/fees.js';
import {tariffGuideHTML} from '../public/js/station-details.js';

const now = Date.parse('2026-12-30T15:00:00Z');
const catalog = JSON.parse(readFileSync(new URL('../public/data/fees.json',import.meta.url)));
function pending() {
  const data=publishedRates(), pi=data.operators.find(r=>r.id==='PI');
  pi.reviewedOn='2026-12-30';
  pi.from='2026-12-31';
  pi.until='2027-01-01';
  pi.bands[0][2]=310;
  return {data,pi};
}
const station={operatorId:'PI',operatorName:'GS차지비',id:'PI000100',regionCode:'41',
  chargers:[{id:'01',type:'02',outputKw:7,method:'단독'}]};

test('only a newer reviewed schedule changes cards, at KST boundaries, without promotion to applied',()=>{
  const {data}=pending();
  assert.equal(mergeRates(new Map(),data,now-1).size,0);
  const standards=mergeRates(new Map(),data,now);
  assert.equal(standards.size,1);
  const db={standards};
  assert.deepEqual(stationPrices(db,station,{now})[0],{badge:'표준',member:310,nonmember:470});
  assert.match(tariffGuideHTML(db,station,{now}),/310<\/td>.*470<\/td>/);
  assert.match(tariffGuideHTML(db,station,{now}),/2026.12.31/);
  const end=now+86400000;
  assert.equal(stationPrices(db,station,{now:end})[0].badge,'미확인');
  assert.doesNotMatch(tariffGuideHTML(db,station,{now:end}),/310|470/);
  assert.equal(mergeRates(standards,publishedRates(),now).get('PI').bands[0][2],310);
});

test('invalid, ambiguous or held private data never override last good rates',()=>{
  assert.equal(publishedRates().operators.length,15);
  for(const mutate of [
    (r,d)=>d.operators.push(r), r=>r.id='PL', r=>r.source+='X', r=>r.from='2026-02-30',
    r=>r.reviewedOn='2027-01-01', r=>r.bands.pop(),r=>r.bands[0][0]=3,
    r=>r.bands[0][3]=500, r=>r.bands[0][2]=0, r=>r.bands[0][2]='350', r=>r.outlet=null
  ]) {
    const {data,pi}=pending();
    mutate(pi,data);
    assert.equal(mergeRates(new Map(),data,now).size,0);
  }
  assert.throws(()=>mergeRates(new Map(),{...pending().data,unit:'min'},now));
});

test('daily public price changes require the complete, effective, non-regressing five-tier source',()=>{
  const refresh=new TariffRefresh();
  assert.equal(refresh.accept(catalog,now).operators.length,1);
  const next=structuredClone(catalog);
  next.operators[0].rates[0].minPrice=next.operators[0].rates[0].maxPrice=320;
  next.operators[0].updatedAt='2026-12-30';
  for(const mutate of [
    d=>d.source.url+='X', d=>d.mode='licensed_publisher',d=>d.operators.push(d.operators[0]),
    (_,r)=>r[0].maxKwExclusive=31,(_,r)=>r[0].maxPrice=400,(_,r)=>r[0].basis='published_tariff_average',
    (_,r)=>r[0].effectiveUntil='2026-12-31',(_,r)=>r.forEach(b=>b.effectiveFrom='2027-01-01')
  ]) {
    const bad=structuredClone(next);mutate(bad,bad.operators[0].rates);
    assert.equal(referenceVersion(bad,now),null);
  }
  for (const value of [next,null,catalog,{...next,unit:'minute'}])
    assert.equal(refresh.accept(value,now).operators[0].rates[0].minPrice,320);
});

test('fetches only the local published schedule, at most hourly after success, and retains last-good on failure',async()=>{
  const refresh=new TariffRefresh();
  let calls=0;
  const get=async(url,options)=>{
    calls++;
    assert.ok(url.pathname.endsWith('/standard-tariffs.json'));
    assert.equal(options.redirect,'error');
    if(calls>1) throw Error('offline');
    return {ok:true,json:async()=>pending().data};
  };
  for (const elapsed of [0,60000,3600000,3660000]) await refresh.update(now+elapsed,get);
  assert.equal(calls,2);
  assert.equal(refresh.accept(null,now).standards.get('PI').bands[0][2],310);
});
