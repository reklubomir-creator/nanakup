import {test} from 'node:test'
import assert from 'node:assert/strict'
import worker from './ocr.mjs'
const origin='https://reklubomir-creator.github.io'
const url='https://nanakup.rek-lubomir.workers.dev/ocr'
const env={AI:{run(){throw Error('should not be called')}},OCR_LIMIT:{limit(){throw Error('should not be called')}}}
test('missing authentication cannot use AI',async()=>{
 const r=await worker.fetch(new Request(url,{method:'POST',headers:{Origin:origin,'Content-Type':'image/jpeg'},body:new Uint8Array([255,216,255,1])}),env)
 assert.equal(r.status,401)
})
test('unapproved origin cannot access OCR',async()=>{
 const r=await worker.fetch(new Request(url,{method:'POST',headers:{Origin:'https://example.com'}}),env)
 assert.equal(r.status,403);assert.equal(r.headers.get('access-control-allow-origin'),null)
})
test('CORS preflight authorizes only known app',async()=>{
 const r=await worker.fetch(new Request(url,{method:'OPTIONS',headers:{Origin:origin}}),env)
 assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),origin)
 assert.match(r.headers.get('access-control-allow-headers'),/Authorization/)
})
test('forged algorithm cannot use AI',async()=>{
 const tok=Buffer.from(JSON.stringify({alg:'none',kid:'test'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:'forged'})).toString('base64url')+'.xxx'
 const r=await worker.fetch(new Request(url,{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+tok}}),env)
 assert.equal(r.status,401)
})
