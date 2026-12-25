import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const base=new URL('../public/vendor/hannun-map-0.4.32/',import.meta.url)
test('map runtime lock and filter styles',()=>{
 const lock=JSON.parse(readFileSync(new URL('lock.json',base)))
 assert.equal(lock.commit,'39ed7d2287d40dc8963ccc7b9c53f5ea102149a9')
 for(const [name,digest] of Object.entries(lock.files)){
   assert.equal(createHash('sha256').update(readFileSync(new URL(name,base))).digest('hex'),digest,name)
 }
})
