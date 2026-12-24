import {mkdir,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import {gunzipSync} from 'node:zlib';
import {isOpen24} from '../public/js/domain.js';
const base='https://ev.softm.net/';
const source='https://www.data.go.kr/data/15076352/openapi.do';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const link=(href,label)=>`<a href="${esc(href)}">${esc(label)}</a>`;
const schema=o=>`<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org',...o}).replaceAll('<','\\u003c')}</script>`;
const faq=[
['충전 대기라면 바로 충전할 수 있나요?','충전 대기는 마지막으로 확인한 충전기 상태입니다. 예약이나 도착 시 이용을 보장하지 않습니다. 상세 화면에서 마지막 확인 시각과 이용 제한을 함께 확인하세요.'],
['급속 충전소는 어떻게 찾나요?','지도에서 충전 출력을 50 kW 이상으로 설정하고 내 차에 맞는 커넥터를 선택하세요. 두 조건을 같은 충전기가 만족해야 합니다. 실제 충전 속도는 차량과 배터리 상태에 따라 달라집니다.'],
['24시간 운영이면 누구나 들어갈 수 있나요?','운영시간과 출입 조건은 별개입니다. 아파트나 사내 주차장은 입주민이나 직원만 출입할 수 있습니다. 이용 제한과 주차 안내를 확인하세요.'],
['충전 요금과 주차료는 어떻게 확인하나요?','충전기 상세에서 운영사와 요금 정보를 확인하세요. 공공 기준요금과 실제 회원·비회원·로밍 요금은 다를 수 있습니다. 주차료가 미확인이면 무료로 볼 수 없습니다.'],
['위치 권한 없이도 검색할 수 있나요?','지역 목록을 열거나 검색창에 충전소명 또는 주소를 입력하세요. 내 위치를 제공하지 않아도 전국 검색을 사용할 수 있습니다.']];
export async function buildSeo(out,manifest){
 const urls=['','data-status.html','privacy.html'];
 const page=async(route,title,desc,body,parents=[],extra=[])=>{
  const url=base+route, trail=[['','충전한눈'],...parents,[route,title]];
  const crumb={'@type':'BreadcrumbList',itemListElement:trail.map(([p,name],i)=>({'@type':'ListItem',position:i+1,name,item:base+p}))};
  const html=`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | 충전한눈</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(title)} | 충전한눈"><meta property="og:url" content="${url}"><meta property="og:image" content="${base}icon-192.png"><meta property="og:description" content="${esc(desc)}">
${[crumb,...extra].map(schema).join('\n')}
<style>body{max-width:780px;margin:auto;padding:28px 20px 64px;font:17px/1.7 system-ui,sans-serif;color:#152e2a;word-break:keep-all;overflow-wrap:anywhere}a{color:#006652;text-underline-offset:4px}nav,footer,small{font-size:15px;color:#475f5a}h1{font-size:clamp(26px,5vw,38px);line-height:1.3}h2{font-size:21px;margin:32px 0 8px}ul{padding:0;list-style:none}li,footer{border-top:1px solid #d9e6e1;padding:13px 0}li a{font-weight:650}.cta a{display:inline-block;padding:12px 18px;border-radius:10px;background:#006652;color:white;text-decoration:none}footer{margin-top:36px}</style></head>
<body><nav>${trail.slice(0,-1).map(([p,n])=>link('/'+p,n)).join(' › ')}</nav><main><h1>${esc(title)}</h1><p>${esc(desc)}</p>${body}</main>
<footer>충전한눈은 ${link(source,'한국환경공단 전기자동차 충전소 정보')}를 활용하는 민간 서비스입니다. ${link('/data-status.html','수집 현황')} · ${link('/guide/','이용 안내')} · ${link('/','충전소 지도')}</footer></body></html>`;
  const dir=path.join(out,decodeURIComponent(route));await mkdir(dir,{recursive:true});await writeFile(path.join(dir,'index.html'),html);urls.push(route);
 };
 const regions=[],root=['region/','지역별 전기차 충전소'];
 const list=rows=>`<ul>${rows.map(([p,n])=>`<li>${link('/'+p,n)}</li>`).join('')}</ul>`;
 const groups=[['','',{},()=>true],['fast/','50 kW 이상 ',{kw:'50'},s=>s.chargers.some(c=>Number.isFinite(c.outputKw)&&c.outputKw>=50)],['24h/','24시간 운영 ',{open24:'1'},isOpen24]];
 if(['live','snapshot'].includes(manifest.mode))for(const entry of manifest.regions){
  const bytes=await readFile(path.join(out,'data',entry.path));
  const data=JSON.parse((bytes[0]===31 && bytes[1]===139 ? gunzipSync(bytes) : bytes).toString('utf8'));
  if(data.mode==='demo'||!data.stations.length)continue;
  const code=String(entry.code),name=entry.name||data.regionName;
  if(!name||!/^[\w-]+$/.test(code))continue;
  const districts=new Map();
  for(const s of data.stations){
   const parts=String(s.address||'').trim().split(/\s+/);
   if(parts[0]?.startsWith('세종')||!/^[가-힣]{1,10}[시군구]$/.test(parts[1]||''))continue;
   const key=parts[1];
   if(!districts.has(key))districts.set(key,[]);
   districts.get(key).push(s);
  }
  const top=`region/${code}/`,children=[];
  for(const [district,stations] of [...districts,['',data.stations]]){
   if(district&&stations.length<3)continue;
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
 await page('guide/','전기차 충전소 이용 안내','충전한눈에서 커넥터와 출력, 충전 상태, 요금 및 출입 조건을 확인하는 방법입니다.',`<p class="cta">${link('/region/',root[1])}</p>`+faq.map(([q,a])=>`<h2>${esc(q)}</h2><p>${esc(a)}</p>`).join(''),[],[{'@type':'FAQPage',mainEntity:faq.map(([name,text])=>({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}}))}]);
 if(new Set(urls).size!==urls.length)throw Error('Duplicate SEO page');
 await writeFile(path.join(out,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u=>`<url><loc>${base+u}</loc></url>`).join('\n')}\n</urlset>\n`);
 console.log('SEO URLs:',urls.length);
}
