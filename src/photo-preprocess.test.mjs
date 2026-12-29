import {test} from 'node:test'
import assert from 'node:assert/strict'
import {coolInkMask} from './photo-preprocess.ts'
test('teal handwriting is isolated from white paper and wood',()=>{
 const w=80,h=80, data=new Uint8ClampedArray(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const color=x<40?[240,237,228,255]:[155,90,30,255]
  data.set(x>=10&&x<=34&&y>=10&&y<=34?[90,165,155,255]:color,(y*w+x)*4)
 }
 const mask=coolInkMask(data,w,h)
 assert.deepEqual([mask.left,mask.top,mask.width,mask.height],[10,10,25,25])
 assert.equal(mask.pixels[(10*w+10)*4],0)
 assert.equal(mask.pixels[(10*w+75)*4],255)
})
