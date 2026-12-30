// Usage: node scripts/tariff-coverage.mjs <local worker data directory> > docs/TARIFF-COVERAGE.md
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {stationPrices} from '../public/js/fees.js';
import {tariffs} from '../public/js/tariff-book.js';

const dir = process.argv[2];
// Optional path to the trusted prior checkout, for a like-for-like migration audit.
const baseline = process.argv[3] && await import(pathToFileURL(join(process.argv[3],'public/js/fees.js')));
const reasons = new Map(), deltas = new Map();
const labelsByReason = {permission:'이용 조건 보류',unresolved:'현행 단가·계약 대조 필요',
  open_unmapped:'공개 스케줄과 기기 연결 미확인',사업자:'등록 단가 없음 또는 명칭 불일치'};
const read = name => readFile(join(dir,name));
const manifest = JSON.parse(await read('manifest.json'));
const fees = JSON.parse(await read('fees.json'));
const now = Date.parse(manifest.generatedAt);
assert.ok(Number.isFinite(now) && manifest.mode === 'snapshot');
assert.deepEqual(fees,JSON.parse(await readFile(new URL('../public/data/fees.json',import.meta.url))),
  'Review new worker fee input before publishing a baseline');
const groups = new Map(), stations = new Set(), regions = new Set();
const empty = () => ({names:new Map(),total:0,member:0,guest:0,both:0,any:0,적용:0,표준:0,별도:0,미확인:0});
const all = empty();
for (const entry of manifest.regions) {
  assert.match(entry.path,/^releases\/[a-zA-Z0-9-]+\/regions\/\d+\.json\.gz$/);
  const raw = await read(entry.path);
  assert.equal(raw.length,entry.compressedBytes);
  const region = JSON.parse(gunzipSync(raw));
  assert.ok(region.complete && region.generatedAt === manifest.generatedAt &&
    region.regionCode === entry.code && !regions.has(entry.code));
  regions.add(entry.code);
  assert.equal(region.stations.length,entry.stationCount);
  let count=0;
  for (const station of region.stations) {
    assert.ok(!stations.has(station.id),station.id);
    stations.add(station.id);
    const key = station.operatorId;
    if (!groups.has(key)) groups.set(key,empty());
    const group = groups.get(key);
    const prices = stationPrices(fees,station,{now});
    const prior = baseline?.stationPrices(fees,station,{now}) || prices;
    assert.equal(prior.length,prices.length);
    prior.forEach((old,i)=>{
      const current = prices[i];
      if (old.member > 0 || old.nonmember > 0) {
        assert.deepEqual(current,old,station.id+' existing quote changed');
        return;
      }
      const reason = labelsByReason[old.reason] || old.reason;
      assert.ok(reason);
      const k = old.badge+' | '+reason;
      const r = reasons.get(k) || {total:0,added:0};
      reasons.set(k,r);
      r.total++;
      if (current.member > 0 || current.nonmember > 0) {
        r.added++;
        const d = deltas.get(key) || {both:0,member:0,guest:0};
        deltas.set(key,d);
        d[current.member && current.nonmember ? 'both' : current.member ? 'member' : 'guest']++;
      }
    });
    const n = station.operatorName;
    group.names.set(n,(group.names.get(n)||0)+prices.length);
    for (const price of prices) {
      count++;
      const member = price.member > 0, guest = price.nonmember > 0;
      assert.equal(member || guest,['적용','표준'].includes(price.badge));
      for (const row of [group,all]) {
        row.total++;
        row[price.badge]++;
        if (member) row.member++;
        if (guest) row.guest++;
        if (member && guest) row.both++;
        if (member || guest) row.any++;
      }
    }
  }
  assert.equal(count,entry.chargerCount);
}
assert.equal(stations.size,manifest.totalStations);
assert.equal(all.total,manifest.totalChargers);
const sorted = [...groups].sort((a,b)=>b[1].total-a[1].total || a[0].localeCompare(b[0]));
const num = v=>v.toLocaleString('en-US');
const percent = (n,d)=>d ? (100*n/d).toFixed(2)+'%' : '—';
const labels = {public_fact:'공식 단가 참고',public_schedule:'공공 공표',variable:'변동',permission:'약관 보류',unresolved:'대조 보류',open_unmapped:'개방 · 연결 보류'};
// Name matches from the Dec 29 public directory are discovery leads only.
// They never participate in the matching engine or transfer a portal price.
const directory = new Set('PI PL EV PW LU ST HM CV HY SF ME JA EC PC EP PK HU BN RE JE TS KL LI SZ TD IC BE DY MO NS CI GR EO NU DC SG BT SO AM AH IV RS GS NE CP PM NH WB MT MX BP TR HP SB CR EH EB WJ L3 CA SD DO AL EA NX DD AZ PT LT OS LD MI AC EW KK NB MV AE DR KG ET GT YJ'.split(' '));
function print(code,row) {
  const name = [...row.names].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0],'ko'))[0]?.[0] ?? '전국';
  const book = tariffs[code];
  const source = book ? '['+labels[book.use]+']('+book.source+')' : code ? (directory.has(code) ? '누리집 명칭 일치 · 보류' : '공식 근거 미확인') : '합계';
  const values = [row.total,row.member,row.guest,row.both,row.any,row.적용,row.표준,row.별도,row.미확인].map(num);
  values.splice(4,0,percent(row.both,row.total));
  values.splice(6,0,percent(row.any,row.total));
  console.log('| '+[code,name.replace(/[|<>\r\n]/g,' '),...values,source].join(' | ')+' |');
}
console.log('# 충전기별 요금 표시 범위\n');
console.log('한국환경공단 [전기자동차 충전소 정보](https://www.data.go.kr/data/15076352/openapi.do)를 충전한눈이 가공했습니다. [게시 자료](https://softm.github.io/evchargingstation-worker/data/'+manifest.regions[0].path+') 기준 '+manifest.generatedAt+' (UTC), 설비 갱신 '+manifest.inventoryUpdatedAt+' (UTC).\n');
console.log(num(regions.size)+'개 지역 · '+num(stations.size)+'개소 · '+num(groups.size)+'개 운영 코드 · '+num(all.total)+'기. 운영 코드별 최다 등록 명칭을 대표로 표시합니다. 같은 코드의 다른 명칭도 분모에 포함하며 금액은 허용한 명칭에만 연결합니다.\n');
console.log('두 요금은 회원가와 비회원가가 모두 있는 기기, 하나 이상은 한쪽만 있는 기기도 포함합니다. 비율의 분모는 해당 행의 전체 기기입니다. 요금 출처 링크는 참고용이며 별도와 미확인은 단가를 계산하지 않습니다. [검증 기준과 이용 범위](TARIFF-SOURCES.md)\n');
console.log('| 코드 | 대표 명칭 | 전체 | 회원 | 비회원 | 두 요금 | 비율 | 하나 이상 | 비율 | 적용 | 표준 | 별도 | 미확인 | 근거 |');
console.log('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|');
print('',all);
for (const [code,row] of sorted) print(code,row);

const hash = createHash('sha256').update(await read('manifest.json')).digest('hex');
console.log('\nManifest SHA-256 \u0060'+hash+'\u0060');
const sum = (list,field)=>[...list.values()].reduce((n,r)=>n+r[field],0);
const original=sum(reasons,'total'), added=sum(reasons,'added');
assert.equal(original-added,all.별도+all.미확인);
assert.equal(added,sum(deltas,'both')+sum(deltas,'guest')+sum(deltas,'member'));
console.log('\n## '+(baseline?'변경 전 미표시 사유와 개선':'미표시 사유')+'\n');
console.log('동일 설비 기준으로 기기마다 처음 보류된 사유 한 개를 집계합니다. 변경 후에도 숫자가 없으면 잔여에 포함합니다.\n');
console.log('| 분류 | 사유 | 대상 | 신규 표시 | 잔여 |\n|---|---|---:|---:|---:|');
for (const [k,r] of [...reasons].sort((a,b)=>b[1].total-a[1].total))
  console.log('| '+k+' | '+[r.total,r.added,r.total-r.added].map(num).join(' | ')+' |');
console.log('| 합계 | | '+[original,added,original-added].map(num).join(' | ')+' |');
if (baseline) {
  console.log('\n## 사업자별 신규 표시\n');
  console.log('| 코드 | 회원·비회원 | 회원만 | 비회원만 | 합계 |\n|---|---:|---:|---:|---:|');
  for (const [key,r] of [...deltas].sort())
    console.log('| '+key+' | '+[r.both,r.member,r.guest,r.both+r.member+r.guest].map(num).join(' | ')+' |');
  console.log('| 합계 | '+[sum(deltas,'both'),sum(deltas,'member'),sum(deltas,'guest'),added].map(num).join(' | ')+' |');
}
