import {createStatusService,StatusError} from './lib/status-service.js';
import {createHandler} from './lib/http.js';
import {shard} from './lib/shards.js';

const origins=new Set(['https://ev.softm.net','https://softm.github.io']);
const root='https://ev.softm.net/data/';
const cacheKey=key=>'https://evchargingstation-status.softm.workers.dev/internal/'+encodeURIComponent(key);
const edge={
  async get(key){return (await caches.default.match(cacheKey(key)))?.json();},
  async set(key,value,{ttl}){await caches.default.put(cacheKey(key),Response.json(value,{headers:{'Cache-Control':'public, max-age='+ttl}}));}
};

export function scheduled(stationId,[regionCode,,observedAt,rows]){
  if(!Number.isFinite(Date.parse(observedAt))||!rows?.length)throw new StatusError('UNCONFIGURED',503);
  return {schemaVersion:1,kind:'station-status',stationId,regionCode,observedAt,complete:true,
    scheduled:true,source:'한국환경공단 정기 수집',chargers:rows.map(([id,status,at])=>({id,status,observedAt:Date.parse(at)>Date.parse(observedAt)?at:observedAt}))};
}
export function workerHandler(env,cache=edge,fetcher=fetch){
  async function read(path){
    try{
      const res=await fetcher(root+path,{redirect:'error',signal:AbortSignal.timeout(3500),cf:{cacheTtl:60,cacheEverything:true}});
      if(res.ok){
        const data=await res.json();
        if(data.schemaVersion===1)return data;
      }
    }catch{}
    throw new StatusError('INVENTORY_UNAVAILABLE',503);
  }
  const registry={total:0,snapshot:scheduled,async lookup(id){
    const {stations}=await read('status-v1/'+shard(id)+'.json');
    return stations && Object.hasOwn(stations,id) ? stations[id] : null;
  }};
  const service=createStatusService({registry,cache,fetcher,serviceKey:env.DATA_GO_KR_SERVICE_KEY||''});
  const health=async()=>{
    const meta=await read('manifest.json');
    if(meta.mode!=='snapshot'||!meta.totalStations)throw new StatusError('INVENTORY_UNAVAILABLE',503);
    registry.total=meta.totalStations;registry.collectedAt=meta.inventoryUpdatedAt;
    const status=await service.health();
    return {...status,platform:'cloudflare',statusCoverageAt:meta.statusCoverageAt};
  };
  return createHandler({...service,health},origins);
}
let handle;
export default {fetch(request,env){
  if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
  handle??=workerHandler(env);
  return handle(request);
}};
