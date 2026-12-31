import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync,gzipSync} from 'node:zlib';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {linkWorkerFees,stageRegions,workerData} from '../scripts/worker-data.mjs';
import {buildEntityPages} from '../scripts/entity/route.mjs';
import {DataClient} from '../public/js/data.js';

const path='releases/20261227T175744-eec4757f03/regions/11.json.gz';
const region={regionCode:'11',complete:true,mode:'snapshot',generatedAt:'2026-12-27T17:57:44Z',stations:[{chargers:[{id:'01'}]}]};
const bytes=gzipSync(JSON.stringify(region));
const entry={code:'11',stationCount:1,chargerCount:1,compressedBytes:bytes.length,path};
const manifest={schemaVersion:1,mode:'snapshot',generatedAt:region.generatedAt,regions:[entry],totalStations:1,totalChargers:1,searchIndex:{path:'search/stations-4e89665f217cf74e42ef.json.gz'}};

test('both status pages link to Worker fees on Pages and keep the local catalog offline',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'ev-status-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const local=await readFile(new URL('../public/data-status.html',import.meta.url),'utf8');
  assert.throws(()=>linkWorkerFees('<html></html>'),/Missing local fee link/);
  for (const remote of [false,true]) {
    await writeFile(join(dir,'data-status.html'),remote?linkWorkerFees(local):local);
    await buildEntityPages(dir,'https://ev.softm.net/');
    for (const file of ['data-status.html','new/data-status.html']) {
      const html=await readFile(join(dir,file),'utf8');
      const urls=[...html.matchAll(/<a\b[^>]*\bhref="([^"]*fees\.json)"/g)].map(m=>m[1]);
      assert.deepEqual(urls,[remote?workerData+'fees.json':'./data/fees.json'],file);
    }
  }
});

test('web and SEO resolve the same project Pages paths, with no web-host data',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'ev-'));
  const visits=[];
  const fake=async url=>{
    visits.push(url.href);
    return new Response(url.href.endsWith('manifest.json')?JSON.stringify(manifest):bytes,
      {headers:{'Access-Control-Allow-Origin':'*'}});
  };
  try {
    await stageRegions(dir,fake);
    assert.deepEqual(visits,[workerData+'manifest.json',workerData+path]);
    assert.deepEqual(JSON.parse(gunzipSync(await readFile(join(dir,path)))),region);
    globalThis.location=new URL('https://ev.softm.net/');
    assert.equal(new DataClient({dataBaseUrl:workerData}).base.href,workerData);
  } finally {delete globalThis.location;await rm(dir,{recursive:true,force:true});}
});
test('reject traversal and external URLs from a published manifest before downloading',async()=>{
  for (const bad of ['../secret','https://example.com/x','/data/test.json']) {
    const fake=async()=>Response.json({...manifest,regions:[{...entry,path:bad}]},{headers:{'Access-Control-Allow-Origin':'*'}});
    await assert.rejects(stageRegions('.',fake),/Invalid region path/);
  }
});
