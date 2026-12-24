import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSite,groupRegions,link} from './index.mjs';

async function site(t,base='https://demo.example/'){
  const out=await mkdtemp(join(tmpdir(),'hannun-'));
  t.after(()=>rm(out,{recursive:true,force:true}));
  return {...createSite({out,base,name:'공원한눈'}),read:file=>readFile(join(out,file),'utf8')};
}
test('Korean names, one canonical, visible FAQ and safe JSON-LD',async t=>{
  const s=await site(t);
  await s.faqPage({route:'지역/',title:'질문',description:'안내',entries:[['운영시간?','</script> & 18시']]});
  const html=await s.read('지역/index.html');
  assert.ok(html.includes('href="'+s.urlFor('지역/')+'"'));
  assert.match(html,/&#60;\/script&#62; &#38; 18시/);
  const objects=[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
  assert.equal(objects[1].mainEntity[0].acceptedAnswer.text,'</script> & 18시');
  assert.equal(objects[0].itemListElement[0].name,'공원한눈');
  await assert.rejects(s.page(encodeURIComponent('지역')+'/','X','Y',''),/Duplicate/);
  await s.finish({summary:'공원 정보',links:[['지역/','지역 안내']]});
  assert.match(await s.read('robots.txt'),/https:\/\/demo.example\/sitemap.xml/);
  assert.ok((await s.read('llms.txt')).includes(s.urlFor('지역/')));
});
test('subdirectory, split sitemap, group minimum and isolation',async t=>{
  const s=await site(t,'https://example.org/demo/');
  assert.deepEqual(groupRegions(['A','A','B',''],x=>x,2),[['A',['A','A']]]);
  await s.page('region/','지역','목록',s.list([['','홈']]));
  assert.deepEqual(await s.finish({chunkSize:1}),{count:2,shards:2});
  assert.match(await s.read('sitemap.xml'),/sitemapindex/);
  assert.match(await s.read('sitemap-2.xml'),/example.org\/demo\/region\//);
  await assert.rejects(s.read('robots.txt'),{code:'ENOENT'});
});
test('reject path traversal, unsafe links and insecure origin',async t=>{
  const s=await site(t);
  for(const key of ['../','%2e%2e/','x%2fy/','//host/','x?y/','x%5cy/'])assert.throws(()=>s.urlFor(key));
  assert.throws(()=>link('javascript:alert(1)','x'));
  assert.throws(()=>createSite({base:'http://example.org/',name:'x'}));
});
