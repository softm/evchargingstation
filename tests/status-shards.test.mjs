import {test} from 'node:test';
import assert from 'node:assert/strict';
import {partition, shard} from '../scripts/status-shards.mjs';
import {validateLiveStatus} from '../public/js/live-status.js';

const stamp='2026-10-21T10:00:00Z';
const id='SE000014';
function snapshot(complete) {
  return partition({regions:[{regionCode:'11',complete,statusCoverageAt:stamp}],
    stations:[[id,'11',null,null,null,null,null,'SE',[['01','04',50,'2',null]]]]});
}

test('status-v1 file names and registration records remain compatible with both Workers',()=>{
  assert.equal(shard(id),'f5');
  assert.equal(shard('ME000001'),'99');
  assert.deepEqual(snapshot(true).get('f5')[id],['11','SE',stamp,[['01','2',null]]]);
  assert.equal(snapshot(false).get('f5')[id][2],null);
});

test('scheduled responses with or without a group expire at the original observation time',()=>{
  const station={id,regionCode:'11'};
  const data={schemaVersion:1,kind:'station-status',stationId:id,regionCode:'11',complete:true,
    observedAt:stamp,scheduled:true,chargers:[{id:'01',status:'2',observedAt:stamp}]};
  for (const response of [data,{...data,stationGroup:'g15'}]) {
    validateLiveStatus(response,station,Date.parse(stamp));
    assert.throws(()=>validateLiveStatus(response,station,Date.parse(stamp)+700000));
  }
});
