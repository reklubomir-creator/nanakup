import test from 'node:test'
import assert from 'node:assert/strict'
import {effectiveListType,remainingText,listTypeLabels,countOpenItems} from './list-types.ts'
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
