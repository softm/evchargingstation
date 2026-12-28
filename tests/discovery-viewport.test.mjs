import assert from 'node:assert/strict';
import test from 'node:test';
import {markerBudget,selectMarkerModels} from '../public/js/map.js';
import {filterStations,DEFAULT_FILTERS} from '../public/js/domain.js';
import {createDemo} from '../public/js/demo.js';
import {shouldFitResults} from '../public/js/discovery-84b3e380a9.mjs';

test('161 → 141 → 0 → 161: unchanged coordinates and viewport at low and high zoom',()=>{
 const {region}=createDemo();
 const all=Array.from({length:161},(_,i)=>({...region.stations[0],id:'S'+i,lat:37.5+i/10000,lng:126.92+i/10000,restricted:i>=141}));
 const bounds={west:126.8,south:37.4,east:127.2,north:37.7};
 for(const zoom of [10,13,16]){
   for(const [patch,n] of [[{},161],[{unrestricted:true},141],[{query:'no-such-match'},0],[{},161]]){
     const rows=filterStations(all,new Map([['11',region]]),{...DEFAULT_FILTERS,...patch});
     const {models}=selectMarkerModels(rows,bounds,{limit:markerBudget(zoom)});
     assert.equal(rows.length,n);
     assert.deepEqual(models.map(m=>[m.id,m.station.lat,m.station.lng]),all.slice(0,n).map(s=>[s.id,s.lat,s.lng]));
   }
 }
 for(const action of ['sort','reset','filter','refresh'])assert.equal(shouldFitResults(action),false);
});
