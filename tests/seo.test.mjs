import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {buildSeo} from '../scripts/seo.mjs';

test('지역 검색 URL, 한글 경로, 운영시간, 출력, 구조화 데이터 및 예시 분리',async t=>{
 const out=await mkdtemp(join(tmpdir(),'ev-seo-'));
 t.after(()=>rm(out,{recursive:true,force:true}));
 await mkdir(join(out,'data'));
 for(const name of ['index.html','privacy.html','data-status.html']) {
  const url='https://ev.softm.net/'+(name==='index.html'?'':name);
  await writeFile(join(out,name),`<head><link rel="canonical" href="${url}"></head>`);
 }
 const stations=Array.from({length:6},(_,n)=>({id:'00'+n,name:'A</script>&'+n,address:'경기도 광명시 테스트길 '+n,useTime:n<4?'24시간':'미확인',chargers:[{outputKw:n>=3?50:7}]}));
 const region={code:'41',name:'경기도',path:'data.json.gz'};
 await writeFile(join(out,'data',region.path),gzipSync(JSON.stringify({stations})));
 const sitemap=()=>readFile(join(out,'sitemap.xml'),'utf8');
 await buildSeo(out,{mode:'demo',regions:[region]});
 assert.doesNotMatch(await sitemap(),/region\/41/);
 await buildSeo(out,{mode:'snapshot',regions:[region]});
 const urls=[...(await sitemap()).matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
 assert.equal(urls.length,11);
 for(const url of urls){
  assert.equal(new URL(url).origin,'https://ev.softm.net');
  assert.equal(new URL(url).search,'');
  assert.equal(new URL(url).hash,'');
  if(url.endsWith('.html')||url==='https://ev.softm.net/')continue;
  const page=await readFile(join(out,decodeURIComponent(new URL(url).pathname),'index.html'),'utf8');
  assert.ok(page.includes('rel="canonical" href="'+url+'"'));
  for(const m of page.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g))JSON.parse(m[1]);
  assert.ok(!page.includes('A</script>'));
  if(url.endsWith('/fast/'))assert.match(page,/kw=50/);
  if(url.endsWith('/24h/'))assert.match(page,/open24=1/);
  if(url.includes(encodeURIComponent('광명시')))assert.ok(page.includes('q='+encodeURIComponent('광명시')));
 }
});

test('SEO build refuses existing noindex pages instead of publishing them in a sitemap',async t=>{
 const out=await mkdtemp(join(tmpdir(),'ev-seo-invalid-'));
 t.after(()=>rm(out,{recursive:true,force:true}));
 for(const name of ['index.html','privacy.html','data-status.html']) {
  const url='https://ev.softm.net/'+(name==='index.html'?'':name);
  await writeFile(join(out,name),`<head><link rel="canonical" href="${url}">${name==='privacy.html'?'<meta name="robots" content="noindex">':''}</head>`);
 }
 await assert.rejects(buildSeo(out,{mode:'demo',regions:[]}),/Noindex sitemap page/);
});
