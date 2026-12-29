import {test} from 'node:test'
import assert from 'node:assert/strict'
import {materialKind,readPastedText} from './import-material.ts'
test('clipboard recognizes PDFs with empty MIME and image clipboard data',()=>{
  assert.equal(materialKind({name:'dodaci.PDF',type:''}),'pdf')
  assert.equal(materialKind({name:'',type:'application/pdf'}),'pdf')
  assert.equal(materialKind({name:'clipboard',type:'image/png'}),'image')
  assert.equal(materialKind({name:'IMG_1234.HEIC',type:''}),'image')
  assert.equal(materialKind({name:'x.docx',type:'application/octet-stream'}),'unknown')
})
test('clipboard parses Czech list text and quantities with editable results',()=>{
  const results=readPastedText('Nákupní seznam\n☐ Mléko 2 l\n☐ Vejce 10 ks\n☐ 3 × Rohlík')
  assert.deepEqual(results.items,[{name:'Mléko',qty:'2 l'},{name:'Vejce',qty:'10 ks'},{name:'Rohlík',qty:'3'}])
})
test('empty or summary-only pasted text does not create items',()=>assert.throws(()=>readPastedText('Celkem: 100 Kč\n123'),/nenašel položky/))
