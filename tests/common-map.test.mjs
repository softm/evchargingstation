import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const base=new URL('../public/vendor/hannun-map/',import.meta.url)
test('map runtime lock and filter styles',()=>{
 const lock=JSON.parse(readFileSync(new URL('lock.json',base)))
 assert.equal(lock.commit,'c1146b9b1ae1c11337e442edce5d9f31010c49f7')
 assert.equal(lock.version,'0.4.56')
 assert.equal(lock.files['link-actions.mjs'],'04d166bc1adc1f8f1d554c39154720bb8afebf405f03bab1475c5e07f07b53cc')
 for(const [name,digest] of Object.entries(lock.files)){
   assert.equal(createHash('sha256').update(readFileSync(new URL(name,base))).digest('hex'),digest,name)
 }
})

import {linkActionPolicy} from '../public/vendor/hannun-map/link-actions.mjs'
import {createCollectionShareUrl,readCollectionShareUrl} from '../public/vendor/hannun-map/collection-share.mjs'
test('share priority and public list isolation',()=>{
 const share=()=>{}
 assert.equal(linkActionPolicy({navigator:{share,userAgent:'Android'}}).primary,'share')
 assert.equal(linkActionPolicy({navigator:{share,userAgent:'Windows'}}).primary,'copy')
 assert.equal(linkActionPolicy({navigator:{userAgent:'Android'}}).primary,'copy')
 assert.equal(linkActionPolicy({HannunTextShare:{postMessage:share}}).primary,'share')
 const site='evchargingstation'
 const href=createCollectionShareUrl('https://example.org/?token=private&lat=37#private',{site,kind:'comparison',ids:['a','b','a']})
 assert.deepEqual([...new URL(href).searchParams.keys()],['hns'])
 assert.equal(new URL(href).hash,'')
 assert.deepEqual(readCollectionShareUrl(href,{site}).ids,['a','b'])
 assert.ok(readCollectionShareUrl(href,{site:'another'}).error)
})

test('the browser workspace URL identifies the locked module across PWA updates',()=>{
 const lock=JSON.parse(readFileSync(new URL('lock.json',base)))
 const source=readFileSync(new URL('../public/js/workspace.js',import.meta.url),'utf8')
 const version=lock.files['service-workspace.mjs'].slice(0,16)
 assert.ok(source.includes('/service-workspace.mjs?v='+version))
})
