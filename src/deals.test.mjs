import test from 'node:test'
import assert from 'node:assert/strict'
import {activeDeals,matchesDeal,recommendations,searchDealsUrl,pragueToday,safeSource,flyerDates,flyerStatus} from './deals.ts'
const today='2026-12-29'
const deal={retailer:'Albert',product:'Máslo',offer:'Máslo',packageSize:'250 g',priceCzk:22.9,unitPriceCzk:91.6,unit:'kg',validFrom:'2026-12-27',validTo:'2027-01-03',sourceUrl:'https://letakovalupa.cz/albert/letak-pro-hypermarkety-27-12-2026/strana-27#offer-maslo',loyaltyRequired:false,verifiedOn:today}
const data={generatedOn:today,reportOk:true,flyersOk:true,offers:[deal]}
test('only valid real price report and selected retailer',()=>{
 assert.deepEqual(activeDeals(data,['albert'],today),[deal])
 assert.deepEqual(activeDeals(data,['penny'],today),[])
 assert.deepEqual(activeDeals({...data,generatedOn:'2026-12-20'},['albert'],today),[])
 assert.deepEqual(activeDeals({...data,offers:[{...deal,validFrom:'2026-12-30'}]},['albert'],today),[])
 assert.deepEqual(activeDeals({...data,offers:[{...deal,validTo:'2026-12-28'}]},['albert'],today),[])
 assert.deepEqual(activeDeals({...data,offers:[{...deal,priceCzk:0},{...deal,sourceUrl:'javascript:void(0)'},{...deal,verifiedOn:'2025-01-01'}]},['albert'],today),[])
})
test('conservative match: butter but never peanut butter',()=>{
 assert.equal(matchesDeal('MÁSLO',deal),true)
 assert.equal(matchesDeal('Máslo 250 g',deal),true)
 assert.equal(matchesDeal('Arašídové máslo',deal),false)
 assert.equal(matchesDeal('Máslová dýně',deal),false)
 assert.equal(matchesDeal('Bílý jogurt',{...deal,product:'Bílý jogurt',offer:'Valašsko bílý jogurt'}),true)
 assert.equal(matchesDeal('Jogurt jahodový',{...deal,product:'Bílý jogurt',offer:'Valašsko bílý jogurt'}),false)
})
test('compare prices per equivalent unit, not cheaper package',()=>{
 const small={...deal,priceCzk:15,unitPriceCzk:150,packageSize:'100g'}
 assert.deepEqual(recommendations('máslo',[small,deal]),[deal,small])
})
test('accurate search link, source URL and Prague day',()=>{
 assert.equal(new URL(searchDealsUrl('mléko & kakao')).searchParams.get('f'),'mléko & kakao')
 assert.equal(safeSource('https://letakovalupa.cz.evil.test/'),false)
 assert.equal(pragueToday(new Date('2026-12-28T23:59:00Z')),today)
})

test('RSS editions distinguish current from upcoming or expired across new year',()=>{
 assert.deepEqual(flyerDates('2.–5. 1. 2027'),{from:'2027-01-02',to:'2027-01-05'})
 assert.deepEqual(flyerDates('28. 12. 2026 – 3. 1. 2027'),{from:'2026-12-28',to:'2027-01-03'})
 assert.equal(flyerStatus('2.–5. 1. 2027',today),'upcoming')
 assert.equal(flyerStatus('28. 12. 2026 – 3. 1. 2027',today),'active')
 assert.equal(flyerStatus('16.–28. 12. 2026',today),'expired')
 assert.equal(flyerStatus('53. týden',today),'unknown')
 assert.equal(flyerDates('31.–31. 2. 2027'),null)
})
test('individual juice recommendation, explicit retailer/store filter and expiry',async()=>{
 const {supplementalDeals}=await import('./deals.ts')
 const offers=supplementalDeals(['qanto','albert'],today)
 assert.equal(recommendations('Džus',offers)[0].retailer,'Qanto')
 assert.equal(recommendations('Džus',offers)[0].priceCzk,28.19)
 assert.equal(recommendations('Džus',supplementalDeals(['albert'],today))[0].retailer,'Albert')
 assert.deepEqual(supplementalDeals(['qanto','albert'],'2027-01-04'),[])
})
test('inline recommendations are absent if no verified match or disabled',async()=>{
 const {inlineRecommendation}=await import('./deals.ts')
 assert.equal(inlineRecommendation('Cibule žlutá',[deal],true),undefined)
 assert.equal(inlineRecommendation('Máslo',[deal],false),undefined)
 assert.equal(inlineRecommendation('Máslo',[deal],true),deal)
})
