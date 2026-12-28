import test from 'node:test'
import assert from 'node:assert/strict'
import {effectiveListType,remainingText,listTypeLabels,countOpenItems,itemStateBatches} from './list-types.ts'
test('legacy list types and explicit shared settings',()=>{
 assert.equal(effectiveListType({name:'Sbalit s sebou'}),'packing')
 assert.equal(effectiveListType({name:' Běžný nákup '}),'shopping')
 assert.equal(effectiveListType({name:'Sbalit s sebou',type:'shopping'}),'shopping')
 assert.equal(effectiveListType({name:'Libovolný seznam',type:'reminders'}),'reminders')
})
test('Czech wording for each list type',()=>{
 assert.equal(remainingText('packing',3),'3 položky ke sbalení')
 assert.equal(remainingText('reminders',1),'1 připomínka k vyřízení')
 assert.equal(remainingText('reminders',5),'5 připomínek k vyřízení')
 assert.equal(remainingText('shopping',0),'Vše nakoupeno')
 assert.equal(listTypeLabels.packing.placeholder,'Co sbalit?')
 assert.equal(listTypeLabels.reminders.done,'Hotovo')
})
test('overview matches detail including legacy items',()=>{
 assert.equal(countOpenItems([{done:false},{done:false},{done:false},{done:true}]),3)
 assert.equal(countOpenItems([{done:true}]),0)
 assert.equal(countOpenItems([{}]),1)
})

test('reset targets only completed items and keeps IDs unique',()=>{
 const rows=[{id:'a',done:false},{id:'b',done:true,qty:'2',rank:4},{id:'c'},{id:'b',done:true}]
 assert.deepEqual(itemStateBatches(rows,false),[['b']])
 assert.equal(rows[1].done,true)
 assert.equal(rows[1].qty,'2')
 assert.deepEqual(itemStateBatches([{id:'a',done:false}],false),[])
})
test('reset chunks large lists within the Firestore batch limit',()=>{
 const rows=Array.from({length:901},(_,i)=>({id:String(i),done:i!==0}))
 const batches=itemStateBatches(rows,false)
 assert.deepEqual(batches.map(batch=>batch.length),[400,400,100])
 assert.equal(batches.flat().length,900)
 assert.equal(batches.flat().includes('0'),false)
})

test('bulk checking targets only unchecked items, including old rows',()=>{
 const rows=[{id:'a',done:false},{id:'b',done:true},{id:'c'}]
 assert.deepEqual(itemStateBatches(rows,true),[['a','c']])
 assert.deepEqual(itemStateBatches(rows,false),[['b']])
 assert.equal(rows[0].done,false)
 assert.deepEqual(itemStateBatches([{id:'b',done:true}],true),[])
})
