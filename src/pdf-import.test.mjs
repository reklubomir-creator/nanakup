import test from 'node:test'
import assert from 'node:assert/strict'
import {parsePdfLines,textPiecesToLines,PDF_MAX_ITEMS} from './pdf-import.ts'
test('dodací list: pouze položky, zalomený název a více vážených balení',()=>{
 const r=parsePdfLines(['DODACÍ LIST','Objednávka #000','Doručené položky','Čaj 35g','1× 51,21 Kč 51,21 Kč','Rajčata krájená','400g','4× 17,91 Kč 71,64 Kč','Klobása','0.610 kg × 87,96 Kč/kg 53,66 Kč','0.394 kg × 87,96 Kč/kg 34,66 Kč','0.444 kg × 87,96 Kč/kg 39,05 Kč','Doprava a platba','Zákazník: test','Doprava 0,00 Kč'])
 assert.equal(r.format,'receipt')
 assert.deepEqual(r.items,[{name:'Čaj 35g',qty:'1 ks'},{name:'Rajčata krájená 400g',qty:'4 ks'},{name:'Klobása',qty:'3 balení, 1,448 kg'}])
})
test('obecný textový seznam: odrážky, množství a text, bez titulu',()=>{
 assert.deepEqual(parsePdfLines(['Nákupní seznam','☐ Mléko · 2 l','- 3× Jablko','Olej 1 l','Chleba','Doprava 0 Kč']).items,[{name:'Mléko',qty:'2 l'},{name:'Jablko',qty:'3'},{name:'Olej',qty:'1 l'},{name:'Chleba',qty:''}])
})
test('neznámý dodací list nepřidává kontaktní a platební informace',()=>assert.deepEqual(parsePdfLines(['Doručené položky','text','Doprava a platba','Zákazník: test']).items,[]))
test('limity a varování',()=>{const r=parsePdfLines(Array.from({length:PDF_MAX_ITEMS+1},(_,i)=>'Položka '+i));assert.equal(r.items.length,PDF_MAX_ITEMS);assert(r.warnings.some(w=>w.includes('150')))})
test('textové bloky zachovají řádky PDF',()=>assert.deepEqual(textPiecesToLines([{str:'Položka',hasEOL:false,transform:[0,0,0,0,10,90]},{str:' ',hasEOL:false,transform:[0,0,0,0,20,90]},{str:'je',hasEOL:true,transform:[0,0,0,0,30,90]},{str:'2×',hasEOL:true,transform:[0,0,0,0,10,80]}]),['Položka je','2×']))

test('copied receipt without title: no prices as items, original package size and delivered amounts',()=>{
 const r=parsePdfLines(['Černý čaj 35g','1× 51,21 Kč 51,21 Kč','Chléb 1.1kg','1× 59,90 Kč 59,90 Kč','Cuketa zelená 1 ks','1.926 kg × 69,90 Kč/kg 134,63 Kč','Rajčata krájená','400g','4× 17,91 Kč','71,64 Kč','Rýže (4×100 g)','400g','3× 17,91 Kč 53,73 Kč','Klobása','0.610 kg × 87,96 Kč/kg 53,66 Kč','0.394 kg × 87,96 Kč/kg 34,66 Kč','0.444 kg × 87,96 Kč/kg 39,05 Kč','Doprava a platba','Zákazník: test'])
 assert.equal(r.format,'receipt')
 assert.deepEqual(r.items,[
 {name:'Černý čaj 35g',qty:'1 ks'},{name:'Chléb 1.1kg',qty:'1 ks'},
 {name:'Cuketa zelená 1 ks',qty:'1,926 kg'},{name:'Rajčata krájená 400g',qty:'4 ks'},
 {name:'Rýže (4×100 g) 400g',qty:'3 ks'},{name:'Klobása',qty:'3 balení, 1,448 kg'}
 ])
})
test('one complete receipt row, and standalone duplicated prices are never list items',()=>{
 assert.deepEqual(parsePdfLines(['Čaj 35g','1× 51,21 Kč 51,21 Kč']).items,[{name:'Čaj 35g',qty:'1 ks'}])
 assert.deepEqual(parsePdfLines(['51,21 Kč 51,21 Kč','1× 59,90 Kč 59,90 Kč','59,90 Kč']).items,[])
 assert.deepEqual(parsePdfLines(['Nákupní seznam','Mléko 2 l','51,21 Kč 51,21 Kč']).items,[{name:'Mléko',qty:'2 l'}])
})
test('iOS clipboard joins two weighed packages into a single line and sends totals separately',()=>{
 const r=parsePdfLines(['Kuře celé třída A od českého výrobce','1.438 kg × 89,90 Kč/kg 1.426 kg × 89,90 Kč/kg 129,28 Kč','128,20 Kč','Kuřecí stehna od českého výrobce','0.470 kg × 109,90 Kč/kg 51,65 Kč'])
 assert.deepEqual(r.items,[
 {name:'Kuře celé třída A od českého výrobce',qty:'2 balení, 2,864 kg'},
 {name:'Kuřecí stehna od českého výrobce',qty:'0,47 kg'}
 ])
})
test('clipboard joins weighed packages and interleaved prices on the same line',()=>{
 const r=parsePdfLines(['Kuře','1.438 kg × 89,90 Kč/kg 129,28 Kč 1.426 kg × 89,90 Kč/kg 128,20 Kč','Chléb','1× 39,90 Kč 39,90 Kč'])
 assert.deepEqual(r.items,[{name:'Kuře',qty:'2 balení, 2,864 kg'},{name:'Chléb',qty:'1 ks'}])
})
