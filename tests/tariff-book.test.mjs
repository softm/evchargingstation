import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stationPrices} from '../public/js/fees.js';
import {tariffs} from '../public/js/tariff-book.js';
import {chargerRowsHTML,stationFeeCoverage,tariffGuideHTML} from '../public/js/station-details.js';

const now=Date.parse('2026-12-29T00:00:00Z');
const charger={id:'01',type:'02',outputKw:7,method:'단독'};
const station=(operatorId,patch={})=>({id:operatorId+'001234',operatorId,operatorName:tariffs[operatorId].names[0],
  regionCode:'41',name:'시험소',chargers:[charger],...patch});
function price(code,kw=7,patch={},changes={}) {
  const chargers=[{...charger,type:kw>=30?'04':'02',outputKw:kw,...changes}];
  return stationPrices(null,station(code,{chargers,...patch}),{now})[0];
}

test('operator thresholds and guest gaps are independent of the reference card',()=>{
  for (const [id,kw,m,g] of [
    ['PI',7,295,470],['PI',30,307,470],['PI',50,325,470],['PI',100,345,470],['PI',200,345,470],
    ['EV',7,296,380],['EV',100,296,380],['LU',7,295,null],['LU',50,350,null],
    ['NT',7,295,null],['ST',7,295,590],['ST',100,391,590],['HM',7,280,480],['HM',50,320,480],
    ['HY',49,290,400],['HY',50,350,500],['HY',200,390,500],['CV',7,289,590],['CV',100,430,590],
    ['SF',11,294,370],['SF',3.5,260,null],['PC',50,345,450],['GS',100,347,448],
    ['BN',7,324.4,324.4],['PK',100,347.2,400],['ER',50,320,480]
  ]) assert.deepEqual(price(id,kw),{badge:'표준',member:m,nonmember:g},id+' '+kw);
  assert.equal(price('NT',7,{operatorName:'한국전자금융(주)'}).member,295);
  assert.equal(price('EV',7,{operatorName:'주식회사 에버온'}).member,296);
});

test('no invented amounts for missing, ambiguous or out-of-scope evidence',()=>{
  for(const patch of [{operatorName:'포스코ICT'},{id:'',summaryOnly:true},{regionCode:'11'},
    {chargers:[charger,charger]},{note:'서울시 지원사업 충전기'}, {operatorId:'toString'}]) {
    const row=price('PI',7,patch);
    assert.equal(row.member,undefined);
    assert.equal(row.nonmember,undefined);
  }
  for(const changes of [{id:1},{type:'06'},{outputKw:null},{outputKw:'7'},{outputKw:3},{method:''}])
    assert.equal(price('PI',7,{},changes).badge,'미확인');
  for(const id of ['PL','EC','CO','HE','RE','TS']) assert.equal(price(id).badge,'미확인');
  assert.equal(price('PI',7,{note:'주차 무료'}).badge,'표준');
  assert.equal(price('PI',7,{note:'별도 계약 요금'}).badge,'별도');
  assert.equal(price('CV',100,{facilityDetailCode:'C001'}).badge,'별도');
  assert.equal(price('PW').badge,'별도');
  assert.equal(price('LU',100,{name:'아파트'}).badge,'별도');
  assert.equal(price('PK',120,{},{type:'11'}).badge,'별도');
  const start=Date.parse('2026-07-31T15:00:00Z');
  assert.equal(stationPrices(null,station('PI'),{now:start-1})[0].badge,'미확인');
  assert.equal(stationPrices(null,station('PI'),{now:start})[0].badge,'표준');
});

test('report counts and cards use the same physical chargers with a single source note',()=>{
  const s=station('LU',{chargers:[charger,{...charger,id:'02',method:'동시'},
    {...charger,id:'03',type:'11'}]});
  assert.deepEqual(stationFeeCoverage(null,s,{now}),{total:3,member:1,nonmember:0});
  const html=chargerRowsHTML(s,{},null,{now});
  for(const badge of ['표준','별도','미확인'])
    assert.equal(html.split('class="price-badge"').filter(t=>t.startsWith(' data-hn-badge') && t.split('</span>')[0].endsWith('>'+badge)).length,1);
  assert.match(html,/295원\/kWh/);
  assert.match(tariffGuideHTML(null,s,{now}),/voltup.kr\/faq/);
  assert.doesNotMatch(chargerRowsHTML(s,{},null,{now,demo:true}),/price-badge|원\/kWh/);
});

test('published source registry has no ambiguous intervals or numeric prices in held records',()=>{
  for(const [key,book] of Object.entries(tariffs)){
    assert.equal(new URL(book.source).protocol,'https:');
    if(book.use !== 'public_fact') assert.deepEqual(book.bands,[],key);
    let end=-1;
    for(const [lo,hi,m,g] of book.bands){
      assert.ok(lo>=end && hi>=lo,key);
      assert.ok(m>0 && (g===null || g>0),key);
      end=hi;
    }
  }
  assert.equal(price('BE',100).nonmember,null);
});

test('shared output never supplies a guessed connector rating or a guest-to-member copy',()=>{
  const shared={method:'동시'};
  for(const [code,g] of [['PI',470],['CV',590],['ST',590]]) {
    assert.deepEqual(price(code,100,{},{type:'06'}),{badge:'표준',member:null,nonmember:g});
    assert.equal(price(code,100,{name:'별도 계약'},shared).badge,'별도');
  }
  assert.deepEqual(price('PI',7,{},shared),{badge:'표준',member:null,nonmember:470});
  const guest=price('PI',100,{},shared);
  assert.deepEqual(guest,{badge:'표준',member:null,nonmember:470});
  assert.equal(price('PI',100,{regionCode:'11'},shared).badge,'미확인');
  assert.equal(price('PI',100,{address:'서울특별시 강남구'},shared).badge,'미확인');
  assert.equal(price('CV',100,{name:'고속도로 휴게소'},shared).badge,'별도');
  assert.equal(price('ST',100,{},shared).member,391);
  assert.equal(price('ST',14,{},shared).member,295);
  assert.equal(price('BN',100,{},shared).member,347.2);
  for(const id of ['HY','HM','ME','NT','LU']) assert.equal(price(id,100,{},shared).badge,'미확인');
  assert.equal(price('EV',7,{},{method:''}).member,296);
  assert.equal(price('EV',7,{},{method:'기타'}).badge,'미확인');
  assert.equal(price('SF',3).badge,'미확인');
  assert.equal(price('SF',11,{operatorName:'스타코프(주)스타코프'}).member,294);
  const s=station('CV',{chargers:[{...charger,...shared,type:'04',outputKw:100}]});
  assert.deepEqual(stationFeeCoverage(null,s,{now}),{total:1,member:0,nonmember:1});
  assert.match(chargerRowsHTML(s,{},null,{now}),/회원<\/dt><dd><span class="price-unknown">미확인.*비회원<\/dt><dd>590원/);
});
