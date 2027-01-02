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
test('generic whole-word names match inside long advertised titles, but not unrelated substrings',()=>{
 const milk={...deal,product:'Potraviny',offer:'Albert Trvanlivé mléko 3,5%',packageSize:'1 l'}
 assert.equal(matchesDeal('Mléko',milk),true)
 assert.equal(matchesDeal('Mléko 1l',milk),true)
 assert.equal(matchesDeal('Mléko trvanlivé',milk),true)
 assert.equal(matchesDeal('Mléko polotučné',milk),false)
 assert.equal(matchesDeal('Mléko bez laktózy',milk),false)
 assert.equal(matchesDeal('Mléko',{...milk,offer:'Kondenzované mléko'}),false)
 assert.equal(matchesDeal('Mléko',{...milk,offer:'Kokosové mléko'}),false)
 assert.equal(matchesDeal('Máslo',{...deal,offer:'Arašídové máslo'}),false)
 assert.equal(matchesDeal('Máslo',{...deal,product:'Ovoce',offer:'Máslová dýně'}),false)
 assert.equal(matchesDeal('Bílý jogurt',{...deal,product:'Jogurt',offer:'Milko řecký jogurt bílý'}),true)
})
test('actual Albert leaflet example matches mléko and selects the 16.90 Kč pack',async()=>{
 const {supplementalDeals}=await import('./deals.ts')
 const offers=supplementalDeals(['albert'],today)
 assert.equal(recommendations('Mléko',offers)[0].priceCzk,16.9)
 assert.equal(recommendations('Mléko polotučné',offers)[0].priceCzk,24.9)
 assert.equal(recommendations('Mléko trvanlivé polotučné',offers).length,0)
})
test('a specific flavor is not recommended as a different generic product variant',()=>{
 const juice={...deal,product:'Džus',offer:'Pfanner Džus 100% jablko',packageSize:'2 l'}
 assert.equal(matchesDeal('Džus jahodový',juice),false)
 assert.equal(matchesDeal('Džus',juice),true)
 assert.equal(matchesDeal('Pfanner Džus 100% jablko 2l',juice),true)
})


test('loyalty price is visible as an alternative but is not assumed without the selected program',async()=>{
 const {rankedRecommendations,supplementalDeals}=await import('./deals.ts');const offers=[deal,...supplementalDeals(['albert'],'2027-01-02')]
 const plain=rankedRecommendations('Máslo',offers,[]);assert.equal(plain.best.priceCzk,22.9);assert.equal(plain.best.unitPriceCzk,91.6);assert.equal(plain.best.usesLoyalty,false);assert.equal(plain.alternative.priceCzk,19.9);assert.equal(plain.alternative.unitPriceCzk,79.6);assert.equal(plain.best.offer,plain.alternative.offer)
 const member=rankedRecommendations('Máslo',offers,['albert']);assert.equal(member.best.priceCzk,19.9);assert.equal(member.best.usesLoyalty,true);assert.equal(member.best.offer.withoutPriceCzk,22.9);assert.equal(member.alternative,undefined)
 assert.equal(rankedRecommendations('Máslo',offers,['lidl']).best.priceCzk,22.9)
 assert.equal(rankedRecommendations('Arašídové máslo',offers,['albert']).best,undefined)
})
test('verified loyalty offer expiry and selected shops, regular base source unchanged',async()=>{
 const {supplementalDeals,rankedRecommendations}=await import('./deals.ts');
 assert.equal(rankedRecommendations('Máslo',supplementalDeals(['albert'],'2027-01-01'),['albert']).best,undefined)
 assert.equal(rankedRecommendations('Máslo',supplementalDeals(['albert'],'2027-01-04'),['albert']).best,undefined)
 assert.equal(rankedRecommendations('Máslo',supplementalDeals(['lidl'],'2027-01-02'),['albert']).best,undefined)
 assert.equal(rankedRecommendations('Máslo',[deal],['albert']).best.priceCzk,22.9)
})
test('conditional card-only offer never silently represents unconditional checkout price',async()=>{
 const {rankedRecommendations}=await import('./deals.ts'); const conditional={...deal,loyaltyRequired:true,priceCzk:19.9,unitPriceCzk:79.6}; const noCard=rankedRecommendations('Máslo',[conditional],[]);assert.equal(noCard.best,undefined);assert.equal(noCard.alternative.priceCzk,19.9)
 const card=rankedRecommendations('Máslo',[conditional],['albert']);assert.equal(card.best.priceCzk,19.9);assert.equal(card.alternative,undefined)
})
test('bad fallback price is rejected and official store URL is narrowly permitted',()=>{
 const bad={...deal,loyaltyRequired:true,withoutPriceCzk:10,withoutUnitPriceCzk:40};assert.deepEqual(activeDeals({...data,offers:[bad]},['albert'],today),[])
 assert.equal(safeSource('https://www.albert.cz/nase-prodejny/supermarket-letovice-ceskobratrska'),true);assert.equal(safeSource('https://www.albert.cz.evil.example/nase-prodejny/'),false)
})
