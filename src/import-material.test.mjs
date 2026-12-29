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

test('clipboard selection from receipt preserves purchased amount rather than size or price',()=>{
 const result=readPastedText('Alnatura BIO Černý čaj 35g\n1× 51,21 Kč 51,21 Kč\nBílovická pekárna Královopolský chléb 1.1kg\n1× 59,90 Kč 59,90 Kč')
 assert.deepEqual(result.items,[{name:'Alnatura BIO Černý čaj 35g',qty:'1 ks'},{name:'Bílovická pekárna Královopolský chléb 1.1kg',qty:'1 ks'}])
})
test('ruční seznam oddělí počet od názvu',()=>{
 assert.deepEqual(readPastedText('Rohlíky 10\nPivo 5\nSýr 1').items,[{name:'Rohlíky',qty:'10'},{name:'Pivo',qty:'5'},{name:'Sýr',qty:'1'}])
})
