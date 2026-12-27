import {filterStations,distanceKm,insideMapBounds} from './domain.js';

const MAX_VISIBLE=384;
const stamp=t=>Date.parse(t)||0;
const idOK=id=>typeof id==='string' && /^[A-Za-z0-9_-]{1,40}$/.test(id);
const invalid=()=>{throw new Error('INVALID_GROUP_RESPONSE')};

// Bound the work per screen. Include currently unavailable stations. Otherwise
// the availability filter would hide a charger when it becomes available.
export function candidates(scoped,state,bounds,saved,now=Date.now()){
  const lookup=new Map();
  const add=s=>{if(s&&idOK(s.id)&&lookup.size<MAX_VISIBLE)lookup.set(s.id,s)};
  add(state.visible.find(s=>s.id===state.selectedId));
  if(saved){state.visible.slice(0,MAX_VISIBLE).forEach(add);return [...lookup.values()]}
  state.visible.slice(0,Math.min(96,state.listLimit)).forEach(add);
  const inside=bounds?scoped.filter(s=>insideMapBounds(s,bounds)):scoped;
  const nearby=filterStations(inside,state.regions,{...state.filters,available:false},state.favorites,now);
  if(nearby.length>MAX_VISIBLE){
    const d=new Map(nearby.map(s=>[s.id,distanceKm(state.center,s)]));
    nearby.sort((a,b)=>d.get(a.id)-d.get(b.id));
  }
  for(const s of nearby){add(s);if(lookup.size>=MAX_VISIBLE)break}
  return [...lookup.values()];
}

export function validateGroup(body,targets,now){
  const coverage=stamp(body?.statusCoverageAt);
  if(body?.schemaVersion!==1 || body.kind!=='group-status'|| !Number.isSafeInteger(body.seq)||body.seq<0||
    typeof body.generation!=='string'||!body.generation || coverage>now+60000||now-coverage>600000||
    !Array.isArray(body.stations)||body.stations.length!==targets.length)invalid();
  const missing=new Map(targets.map(s=>[s.id,s]));
  for(const s of body.stations){
    const expected=missing.get(s?.stationId);
    if(!expected||expected.regionCode!==s.regionCode||!Array.isArray(s.chargers)||s.chargers.length===0)invalid();
    const ids=new Set(expected.chargers.map(c=>c.id));
    for(const c of s.chargers){
      if(!idOK(c.id)||!ids.delete(c.id)||!/^[0-69]$/.test(c.status)||typeof c.status!=='string'||
        !stamp(c.observedAt)||stamp(c.observedAt)>coverage+60000||
        (c.statusChangedAt!==null&&(!stamp(c.statusChangedAt)||stamp(c.statusChangedAt)>coverage+60000)))invalid();
    }
    if(ids.size)invalid();
    missing.delete(s.stationId);
  }
  return body;
}

export function applyGroup(station,entry,region){
  if(!entry||station.regionCode!==entry.regionCode)return station;
  const rows=new Map(entry.chargers.map(c=>[c.id,c]));
  let changed=false;
  const chargers=station.chargers.map(c=>{
    const newer=rows.get(c.id);
    const previous=Math.max(stamp(c.observedAt),region?.complete===false?0:stamp(region?.statusCoverageAt));
    if(!newer||previous>=stamp(entry.coverage)||stamp(newer.statusChangedAt)<stamp(c.statusChangedAt))return c;
    // Equal state-change times with different statuses cannot safely be advertised as available.
    const conflict=stamp(c.statusChangedAt)>0 && stamp(newer.statusChangedAt)===stamp(c.statusChangedAt)&&newer.status!==c.status;
    changed=true;
    return {...c,status:conflict?'0':newer.status,statusChangedAt:newer.statusChangedAt,
      observedAt:newer.observedAt,statusCoverageAt:entry.coverage};
  });
  return changed?{...station,chargers}:station;
}

export class GroupStatus {
  constructor(base,{fetcher=(url,init)=>fetch(url,init),now=Date.now}={}){
    this.base=base;this.fetcher=fetcher;this.now=now;
    this.entries=new Map();this.epoch=0;this.retry=0;
  }
  cancel(){this.epoch++;this.abort?.abort();this.abort=null;this.pending=false}
  async refresh(stations){
    this.cancel();
    if(!this.base||!stations.length||this.retry>this.now())return false;
    const epoch=this.epoch,stop=this.abort=new AbortController();
    this.pending=true;
    const deadline=setTimeout(()=>stop.abort(),12000);
    const collected=[];
    let generation,scopeSeq,scopeCoverage;
    const read=async rows=>{
      const url=new URL('status/batch',this.base);
      url.searchParams.set('ids',rows.map(s=>s.id).join(','));
      const reply=await this.fetcher(url,{signal:stop.signal,cache:'no-store',credentials:'omit',redirect:'error'});
      if(stop.signal.aborted||this.epoch!==epoch)invalid();
      const data=await reply.json();
      if(!reply.ok&&data?.code==='TOO_MANY_GROUPS'&&rows.length>8){
        const mid=Math.floor(rows.length/2);
        // A nationwide result can touch many groups. Fall back to the snapshot
        // rather than starting an unbounded fan-out.
        if(++splits>4)invalid();
        await read(rows.slice(0,mid));await read(rows.slice(mid));return;
      }
      if(!reply.ok)invalid();
      validateGroup(data,rows,this.now());
      generation??=data.generation;
      scopeSeq??=data.seq;
      scopeCoverage??=data.statusCoverageAt;
      if(data.generation!==generation||scopeSeq!==data.seq||scopeCoverage!==data.statusCoverageAt)invalid();
      for(const station of data.stations)collected.push({...station,coverage:data.statusCoverageAt});
    };
    let splits=0;
    try{
      for(let i=0;i<Math.min(stations.length,MAX_VISIBLE);i+=96)await read(stations.slice(i,i+96));
      if(this.epoch!==epoch||stop.signal.aborted)return false;
      if(this.coverage&&stamp(this.coverage)>stamp(scopeCoverage))invalid();
      if(this.generation===generation&&this.seq>scopeSeq)invalid();
      this.generation=generation;this.seq=scopeSeq;
      this.entries=new Map(collected.map(s=>[s.stationId,s]));
      this.coverage=collected[0].coverage;
      this.error=false;
      return true;
    }catch{
      if(this.epoch===epoch){this.error=true;this.retry=this.now()+60000}
      return false;
    }finally{
      clearTimeout(deadline);
      if(this.epoch===epoch)this.pending=false;
    }
  }
}
