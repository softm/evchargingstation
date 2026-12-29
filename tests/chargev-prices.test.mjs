import test from 'node:test';
import assert from 'node:assert/strict';
import {chargeVPrices,stationPrices} from '../public/js/fees.js';
import {chargerRowsHTML,tariffGuideHTML} from '../public/js/station-details.js';

const now = Date.parse('2026-12-29T01:00:00Z');
const station = {
  id:'PI313875',operatorId:'PI',operatorName:'GS차지비',regionCode:'41',
  address:'경기도 안양시 동안구 시민대로109번길 29',restricted:false,
  chargers:Array.from({length:9},(_,i)=>({
    id:String(i+1).padStart(2,'0'),type:i===8?'04':'02',outputKw:i===8?50:7,
    method:'단독',location:'지상층 F1 10번기둥'
  }))
};
// Synthetic approval and prices for tests only. No production record is implied.
const rate = {
  stationId:station.id,operatorId:'PI',chargerId:'01',type:'02',outputKw:7,method:'단독',
  member:281.5,nonmember:459,plan:'direct',exception:false,basis:'operator_unit',
  reuseApproved:true,source:'https://www.gschargev.co.kr/test-only/unit-01',
  checkedAt:'2026-12-28T00:00:00Z',validFrom:'2026-12-29T01:00:00Z',validUntil:'2026-12-30T00:00:00Z'
};
const catalog = (...chargerRates)=>({schemaVersion:1,currency:'KRW',unit:'kWh',operators:[],chargerRates});
const resolve = (s=station,data=catalog(rate),time=now)=>chargeVPrices(data,s,time).get('01')?.applied ?? null;

test('KECO IDs preserve zeroes and are independent of portal display order and live status',()=>{
  const s={...station,chargers:station.chargers.slice().reverse()};
  const rows=chargerRowsHTML(s,{},catalog(),{now});
  assert.equal((rows.match(/295원\/kWh/g)||[]).length,8);
  assert.equal((rows.match(/325원\/kWh/g)||[]).length,1);
  assert.equal((rows.match(/>표준<\/span>/g)||[]).length,9);
  assert.match(rows,/09번 충전기[\s\S]*?DC콤보[\s\S]*?설치 위치 재확인/);
  assert.doesNotMatch(rows,/적용가 미확인|>적용</);
  assert.equal(resolve(s).member,281.5);
  assert.equal(chargeVPrices(catalog(rate),s,now).get('02').applied,null);
  const dc={...rate,chargerId:'09',type:'04',outputKw:50};
  assert.equal(chargeVPrices(catalog(dc),s,now).get('09').applied,null);
  const corrected={...s,chargers:[{...s.chargers[0],location:'지상주차장 1층'}]};
  assert.equal(chargeVPrices(catalog(dc),corrected,now).get('09').applied.nonmember,459);
});

test('only one matching station, operator, charger, connector, location and single output',()=>{
  for(const patch of [{id:'PI313876'},{operatorId:'ZZ'},{operatorName:'GS칼텍스'},{regionCode:'11'},
    {address:''},{summaryOnly:true},{restricted:true},{restricted:null},{note:'별도 할인'},
    {restrictionReason:'입주민'},{chargers:[...station.chargers,station.chargers[0]]}])
    assert.equal(resolve({...station,...patch}),null,JSON.stringify(patch));
  for(const patch of [{id:1},{id:'1'},{id:'09'},{type:'04'},{type:'06'},{outputKw:3},
    {outputKw:null},{outputKw:'7'},{method:'동시'},{method:''},{location:''}])
    assert.equal(resolve({...station,chargers:[{...station.chargers[0],...patch}]}),null,JSON.stringify(patch));
});

test('standard, unapproved, ambiguous, out-of-term and exception records cannot be applied',()=>{
  for(const patch of [{stationId:'other'},{operatorId:'ZZ'},{chargerId:'1'},{type:'04'},{outputKw:50},
    {method:'듀얼'},{basis:'standard'},{reuseApproved:false},{reuseApproved:'true'},{exception:true},
    {exception:null},{plan:'roaming'},{source:'https://www.gschargev.co.kr/pricing.html'},
    {source:'https://www.gschargev.co.kr/xxx/../pricing.html'},{source:'https://ev.or.kr/fees'},
    {source:'javascript:bad'},{checkedAt:'2026-12-30T00:00:00Z'},{validUntil:null},
    {validFrom:'2026-02-30T00:00:00Z'},{member:-1,nonmember:'470'}])
    assert.equal(resolve(station,catalog({...rate,...patch})),null,JSON.stringify(patch));
  for(const data of [null,{},catalog(rate,rate),{...catalog(rate),currency:'USD'},{...catalog(rate),unit:'min'}])
    assert.equal(resolve(station,data),null);
  assert.equal(resolve(station,catalog(rate),now-1),null);
  assert.equal(resolve(station,catalog(rate),Date.parse(rate.validUntil)),null);
});

test('missing membership stays unknown beside standard rates, and demo never gets an applied quote',()=>{
  const data=catalog({...rate,nonmember:0});
  const html=chargerRowsHTML(station,{},data,{now});
  assert.equal((html.match(/>적용<\/span>/g)||[]).length,1);
  assert.match(html,/회원<\/dt><dd>281.5원\/kWh/);
  assert.match(html,/비회원<\/dt><dd><span class="price-unknown">미확인/);
  assert.match(tariffGuideHTML(data,station,{now}),/적용가 확인 · 회원 1기 · 비회원 0기/);
  assert.doesNotMatch(chargerRowsHTML(station,{},data,{now,demo:true}),/charger-prices|표준요금|281.5원/);
});

test('a confirmed exception hides the generic quote only for that exact unit and validity window',()=>{
  const rates=catalog({...rate,exception:true});
  const results=stationPrices(rates,station,{now});
  assert.equal(results[0].badge,'별도');
  assert.equal(results[0].member,undefined);
  assert.equal(results[1].badge,'표준');
  assert.equal(stationPrices(rates,station,{now:Date.parse(rate.validUntil)})[0].badge,'표준');
  assert.equal(stationPrices(catalog(rate),station,{now})[0].badge,'적용');
});
