import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const base=new URL('../public/vendor/hannun-map/',import.meta.url)
test('map runtime lock and filter styles',()=>{
 const lock=JSON.parse(readFileSync(new URL('lock.json',base)))
 assert.equal(lock.commit,'88aa4cbcc574e46e8d7279d2b6e7fea8fd1ab5d0')
 for(const [name,digest] of Object.entries(lock.files)){
   assert.equal(createHash('sha256').update(readFileSync(new URL(name,base))).digest('hex'),digest,name)
 }
})
