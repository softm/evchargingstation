import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {gunzipSync} from 'node:zlib';
import {isOpen24} from '../public/js/domain.js';
const base='https://ev.softm.net/';
const source='https://www.data.go.kr/data/15076352/openapi.do';
import {createSite,esc,link,groupRegions} from './seo-library.mjs';
const faq=[
['충전 대기라면 바로 충전할 수 있나요?','충전 대기는 마지막으로 확인한 충전기 상태입니다. 예약이나 도착 시 이용을 보장하지 않습니다. 상세 화면에서 마지막 확인 시각과 이용 제한을 함께 확인하세요.'],
['급속 충전소는 어떻게 찾나요?','지도에서 충전 출력을 50 kW 이상으로 설정하고 내 차에 맞는 커넥터를 선택하세요. 두 조건을 같은 충전기가 만족해야 합니다. 실제 충전 속도는 차량과 배터리 상태에 따라 달라집니다.'],
['24시간 운영이면 누구나 들어갈 수 있나요?','운영시간과 출입 조건은 별개입니다. 아파트나 사내 주차장은 입주민이나 직원만 출입할 수 있습니다. 이용 제한과 주차 안내를 확인하세요.'],
['충전 요금과 주차료는 어떻게 확인하나요?','충전기 상세에서 운영사와 요금 정보를 확인하세요. 공공 기준요금과 실제 회원·비회원·로밍 요금은 다를 수 있습니다. 주차료가 미확인이면 무료로 볼 수 없습니다.'],
['위치 권한 없이도 검색할 수 있나요?','지역 목록을 열거나 검색창에 충전소명 또는 주소를 입력하세요. 내 위치를 제공하지 않아도 전국 검색을 사용할 수 있습니다.']];
export async function buildSeo(out,manifest){
 const {page,faqPage,list,finish}=createSite({
  out,base,name:'충전한눈',existing:['','data-status.html','privacy.html'],
  footer:`충전한눈은 ${link(source,'한국환경공단 전기자동차 충전소 정보')}를 활용하는 민간 서비스입니다. ${link('/data-status.html','수집 현황')} · ${link('/guide/','이용 안내')} · ${link('/','충전소 지도')}`
 });
 const regions=[],root=['region/','지역별 전기차 충전소'];
 const groups=[['','',{},()=>true],['fast/','50 kW 이상 ',{kw:'50'},s=>s.chargers.some(c=>Number.isFinite(c.outputKw)&&c.outputKw>=50)],['24h/','24시간 운영 ',{open24:'1'},isOpen24]];
 if(['live','snapshot'].includes(manifest.mode))for(const entry of manifest.regions){
  const bytes=await readFile(path.join(out,'data',entry.path));
  const data=JSON.parse((bytes[0]===31 && bytes[1]===139 ? gunzipSync(bytes) : bytes).toString('utf8'));
  if(data.mode==='demo'||!data.stations.length)continue;
  const code=String(entry.code),name=entry.name||data.regionName;
  if(!name||!/^[\w-]+$/.test(code))continue;
  const districts=groupRegions(data.stations,station=>{
   const [province,district]=String(station.address||'').trim().split(/\s+/);
   return !province.startsWith('세종') && /^[가-힣]{1,10}[시군구]$/.test(district||'') ? district : null;
  },3);
  const top=`region/${code}/`,children=[];
  for(const [district,stations] of [...districts,['',data.stations]]){

   const label=district?`${name} ${district}`:name;
   const route=district?top+encodeURIComponent(district)+'/':top;
   const siblings=[],seen=new Set([stations.map(s=>s.id).join('|')]);
   for(const [suffix,prefix,filters,match] of [groups[1],groups[2],groups[0]]){
    const rows=stations.filter(match),key=rows.map(s=>s.id).join('|');
    if(suffix&&(rows.length<3||seen.has(key)))continue;
    seen.add(key);
    const q=new URLSearchParams({region:code,...(district?{q:district}:{}),...filters});
    const title=`${label} ${prefix}전기차 충전소`,count=rows.length.toLocaleString('ko-KR');
    const sample=rows.slice().sort((a,b)=>b.chargers.length-a.chargers.length||String(a.id).localeCompare(String(b.id))).slice(0,20);
    const items=sample.map((s,i)=>{
     const query=new URLSearchParams(q);query.set('station',s.id);
     return {'@type':'ListItem',position:i+1,name:s.name,url:base+'?'+query};
    });
    const parent=[root,...(district?[[top,name]]:[]),...(suffix?[[route,label]]:[])];
    const info=`${label}의 ${prefix}충전소 ${count}곳을 집계했습니다. 주소와 운영시간을 확인하고 지도에서 충전기별 상태를 조회하세요.`;
    const date=String(data.inventoryUpdatedAt||manifest.inventoryUpdatedAt||'').slice(0,10);
    const body=`<p class="cta">${link('/?'+q,'지도에서 조건으로 검색')}</p>
    ${!suffix&&siblings.length?'<h2>충전 조건별 보기</h2>'+list(siblings):''}
    ${!suffix&&!district&&children.length?'<h2>시·군·구별 보기</h2>'+list(children):''}
    <h2>충전기 수가 많은 충전소 ${sample.length}곳</h2><p>현재 충전 가능 여부는 상세 화면에서 확인하세요. 운영시간과 차량 출입 제한은 다를 수 있습니다.</p>
    <ul>${sample.map((s,i)=>`<li>${link(items[i].url,s.name)}<br>${esc(s.address)}<br><small>전체 충전기 ${s.chargers.length}대 · ${esc(s.useTime||'운영시간 미확인')}</small></li>`).join('')}</ul>
    ${/^\d{4}-\d\d-\d\d$/.test(date)?`<small>시설 자료 기준일 ${date}</small>`:''}`;
    await page(route+suffix,title,info,body,parent,[{'@type':'ItemList',itemListElement:items}]);
    if(suffix)siblings.push([route+suffix,prefix.trim()+` · ${count}곳`]);
   }
   (district?children:regions).push([route,label+` · ${stations.length.toLocaleString('ko-KR')}곳`]);
  }
 }
 await page('region/',root[1],'지역을 선택해 충전소의 주소, 운영시간과 충전기 수를 확인하세요.',regions.length?list(regions):link('/','지도에서 검색하기'));
 await faqPage({
  route:'guide/',title:'전기차 충전소 이용 안내',
  description:'충전한눈에서 커넥터와 출력, 충전 상태, 요금 및 출입 조건을 확인하는 방법입니다.',
  intro:`<p class="cta">${link('/region/',root[1])}</p>`,entries:faq
 });
 const {count,shards}=await finish({
  verifyPages:true,
  summary:'한국환경공단 공공데이터를 이용해 국내 전기차 충전소와 충전기 정보를 제공하는 민간 서비스입니다.',
  links:[['','충전소 지도'],['region/',root[1]],['guide/','충전기 선택, 이용 제한과 요금 안내'],
    ['data-status.html','수집 현황과 확인 시각'],[source,'한국환경공단 원자료']],
  note:'지역 목록은 시설 정보입니다. 충전 대기는 예약이나 도착 시 이용을 보장하지 않습니다. 충전기별 마지막 확인 시각, 운영사 요금과 주차 조건을 확인하세요.'
 });
 console.log('SEO URLs:',count,'sitemaps:',shards);
}
