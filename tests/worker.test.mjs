import {test} from 'node:test';
import assert from 'node:assert/strict';
import {workerHandler} from '../services/status-api/worker.js';
import {partition,shard} from '../services/status-api/lib/shards.js';
import {validateLiveStatus} from '../public/js/live-status.js';
const origin='https://ev.softm.net';
const request=(path,site=origin)=>new Request('https://example.org/api/'+path,{headers:{origin:site}});
const id='SE000014', query='status?stationId='+id+'&region=11';
const stamp=new Date(Date.now()-60000).toISOString();
const parts=partition({regions:[{regionCode:'11',complete:true,statusCoverageAt:stamp}],
  stations:[[id,'11',null,null,null,null,null,'SE',[['01','04',50,'2',null]]]]});
function fixture(key){
  const values=new Map();
  const cache={async get(k){return values.get(k)},async set(k,v){values.set(k,v)}};
  let calls=0;
  const handle=workerHandler({DATA_GO_KR_SERVICE_KEY:key},cache,async url=>{
    if(String(url).endsWith('manifest.json'))return Response.json({schemaVersion:1,mode:'snapshot',totalStations:1});
    if(String(url).endsWith(shard(id)+'.json'))return Response.json({schemaVersion:1,stations:parts.get(shard(id))});
    assert.equal(url.origin,'https://apis.data.go.kr');
    calls++;
    return Response.json({resultCode:'00',pageNo:1,totalCount:1,items:{item:[{statId:id,chgerId:'01',zcode:'11',busiId:'SE',stat:'3'}]}});
  });
  return {handle,count:()=>calls};
}
test('Worker accepts only the published station and region and reuses the upstream result',async()=>{
 const {handle,count}=fixture('test-only');
 assert.equal((await handle(request(query,'https://other.invalid'))).status,403);
 assert.equal((await handle(request(query+'&region=11'))).status,400);
 assert.equal((await handle(request(query.replace('=11','=22')))).status,404);
 assert.equal(count(),0);
 const response=await handle(request(query));
 assert.equal(response.headers.get('access-control-allow-origin'),origin);
 assert.equal((await response.json()).chargers[0].status,'3');
 assert.equal((await (await handle(request(query))).json()).cached,true);
 assert.equal(count(),1);
});
test('unconfigured Worker distinguishes scheduled data and never advances the observation time',async()=>{
 const {handle,count}=fixture('');
 assert.equal((await (await handle(request('health'))).json()).ready,false);
 const data=await (await handle(request(query))).json();
 assert.equal(data.scheduled,true);assert.equal(data.observedAt,stamp);
 validateLiveStatus(data,{id,regionCode:'11'});
 assert.throws(()=>validateLiveStatus(data,{id,regionCode:'11'},Date.now()+700000));
 assert.equal(count(),0);
});
