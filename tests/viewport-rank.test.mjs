import test from 'node:test';
import assert from 'node:assert/strict';
import {selectMarkerModels} from '../public/js/map.js';

test('visible ranks restart at 1 after pan/filter and clear on retained or buffered pins',()=>{
 const rows=Array.from({length:9},(_,i)=>({id:'0'+i,name:'R'+i,lat:37,lng:127+i/100,pricePerKg:10000+i}));
 const view=(west,list=rows)=>selectMarkerModels(list,{west,east:127.09,south:36,north:38},{selectedId:'00',padding:1}).models;
 const active=models=>models.filter(m=>m.rank).sort((a,b)=>a.rank-b.rank).map(m=>[m.id,m.rank]);
 assert.deepEqual(active(view(127)).map(([id])=>id),['00','01','02','03','04']);
 assert.deepEqual(active(view(127.04)).map(([id])=>id),['04','05','06','07','08']);
 assert.deepEqual(active(view(127.07)),[['07',1],['08',2]]);
 assert.deepEqual(active(view(127.07,[])),[]);
 assert.equal(view(127.04).find(m=>m.id==='00').rank,null);
 assert.equal(view(127.04).find(m=>m.id==='04').number,5);

 assert.deepEqual(active(view(127.06,rows.slice().reverse())),[['08',1],['07',2],['06',3]]);
});
