/** Public price report and flyer RSS, downloaded at deploy time. Shopping data stays local. */
export const retailers = [
  {id:'lidl',name:'Lidl'}, {id:'kaufland',name:'Kaufland'}, {id:'penny',name:'Penny'},
  {id:'albert',name:'Albert'}, {id:'tesco',name:'Tesco'}, {id:'billa',name:'Billa'},
  {id:'globus',name:'Globus'}, {id:'qanto',name:'Qanto'}, {id:'terno',name:'Terno'},
  {id:'cba',name:'CBA'}, {id:'jip',name:'JIP'}, {id:'eso-market',name:'ESO market'}
] as const
export type RetailerId = typeof retailers[number]['id']
export type Deal = {retailer:string;product:string;offer:string;packageSize:string;priceCzk:number;unitPriceCzk:number;unit:'kg'|'l'|'ks';validFrom:string;validTo:string;sourceUrl:string;loyaltyRequired:boolean;verifiedOn:string;condition?:string;loyaltyLabel?:string;withoutPriceCzk?:number;withoutUnitPriceCzk?:number;sourceLabel?:string}
export type Flyer = {retailerId:string;title:string;validity:string;sourceUrl:string}
export type DealData = {generatedOn:string;reportOk:boolean;flyersOk:boolean;offers:Deal[];flyers:Flyer[];week?:string;weekFrom?:string;weekTo?:string}
export type DealPrefs = {enabled:boolean;stores:RetailerId[];loyaltyStores:RetailerId[]}
export const defaultPrefs:DealPrefs = {enabled:true,stores:retailers.map(r=>r.id),loyaltyStores:[]}
export const loyaltyPrograms:Partial<Record<RetailerId,string>>={albert:'Můj Albert',lidl:'Lidl Plus',kaufland:'Kaufland Card XTRA',penny:'PENNY karta / aplikace',tesco:'Clubcard',billa:'BILLA klub / aplikace',globus:'Můj Globus',qanto:'Qanto+'}
const storageKey=(uid:string)=>'nanakup:deal-preferences:'+uid
export function loadDealPrefs(uid:string):DealPrefs {
  try {
    const saved=JSON.parse(localStorage.getItem(storageKey(uid))||'null')
    if(saved && Array.isArray(saved.stores))return {enabled:saved.enabled!==false,stores:retailers.filter(r=>saved.stores.includes(r.id)).map(r=>r.id),loyaltyStores:retailers.filter(r=>Array.isArray(saved.loyaltyStores)&&saved.loyaltyStores.includes(r.id)&&loyaltyPrograms[r.id]).map(r=>r.id)}
  }catch{}
  return defaultPrefs
}
export function saveDealPrefs(uid:string,prefs:DealPrefs) {try{localStorage.setItem(storageKey(uid),JSON.stringify(prefs))}catch{}}
export const norm = (value:string)=>value.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9%]+/g,' ').trim()
export const storeId=(name:string)=>retailers.find(r=>norm(r.name)===norm(name))?.id
export const pragueToday=(date=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Prague',year:'numeric',month:'2-digit',day:'2-digit'}).format(date)
export const safeSource=(value:string)=>{try {const u=new URL(value);return u.protocol==='https:'&&(u.hostname==='letakovalupa.cz'||(u.hostname==='www.albert.cz'&&u.pathname.startsWith('/nase-prodejny/')))&&!u.username&&!u.password&&u.port===''}catch{return false}}
const datePattern=/^\d{4}-\d{2}-\d{2}$/
const positive=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>0
export function activeDeals(data:DealData|null,stores:RetailerId[],today=pragueToday()):Deal[] {
  if(!data?.reportOk||!datePattern.test(data.generatedOn)||!Array.isArray(data.offers))return []
  const age=(Date.parse(today)-Date.parse(data.generatedOn))/86400000
  if(!Number.isFinite(age)||age<0||age>3)return []
  return data.offers.filter(d=>{
    const id=typeof d?.retailer==='string'&&storeId(d.retailer)
    return id&&stores.includes(id)&&typeof d.product==='string'&&typeof d.offer==='string'&&typeof d.packageSize==='string'&&
      positive(d.priceCzk)&&positive(d.unitPriceCzk)&&['kg','l','ks'].includes(d.unit)&&typeof d.loyaltyRequired==='boolean'&&
      (d.withoutPriceCzk===undefined&&d.withoutUnitPriceCzk===undefined||d.loyaltyRequired&&positive(d.withoutPriceCzk)&&positive(d.withoutUnitPriceCzk)&&d.withoutPriceCzk>=d.priceCzk&&d.withoutUnitPriceCzk>=d.unitPriceCzk)&&
      typeof d.sourceUrl==='string'&&safeSource(d.sourceUrl)&&datePattern.test(d.validFrom)&&datePattern.test(d.validTo)&&
      datePattern.test(d.verifiedOn)&&d.validFrom<=today&&d.validTo>=today&&d.verifiedOn<=today&&
      (Date.parse(today)-Date.parse(d.verifiedOn))/86400000<=3
  })
}
const aliases:Record<string,string[]> = {
  'bily jogurt':['jogurt','jogurt bily','bile jogurty','bily jogurt'],
  'mekky tvaroh':['tvaroh','tvaroh mekky','mekky tvaroh'],
  'maslo':['maslo'],
  'gouda':['gouda','syr gouda','gouda syr'],
  'eidam':['eidam','syr eidam','eidam syr'],
  'anglicka slanina':['anglicka slanina','slanina anglicka'],
  'zrnkova kava':['zrnkova kava','kava zrnkova'],
  'mleta kava':['mleta kava','kava mleta'],
  'olivovy olej':['olivovy olej','olej olivovy'],
  'cocka':['cocka'],
  'dzus':['dzus','ovocny dzus','dzusy','100% dzus','dzus 100%']
}
/** Match whole Czech words within names. Strip weights/volume, retain meaningful
 * qualifiers (e.g. milk fat, lactose or butter type) to avoid unlike substitutes. */
function matchText(value:string):string {
  const milk=/\bml[eé]k[oay]\b/i.test(value)
  const fat=milk?value.replace(/1[.,]5\s*%/g,' polotucne ').replace(/3[.,]5\s*%/g,' plnotucne ').replace(/0[.,]5\s*%/g,' nizkotucne '):value
  return norm(fat).replace(/\b\d+(?:\s+\d+)?\s*(?:kg|g|ml|l|ks)\b/g,' ').replace(/\b(mleka|mleku)\b/g,'mleko').replace(/\s+/g,' ').trim()
}
const words=(value:string)=>value.split(' ').filter(Boolean)
function allWords(needle:string,haystack:string):boolean{
  const tokens=words(needle), pool=new Set(words(haystack))
  return tokens.length>0&&tokens.every(token=>pool.has(token))
}
const butterSpecial=/\b(?:arasidov\w*|mandlov\w*|orechov\w*|liskooriskov\w*|kesu|pistaciov\w*|kokosov\w*|kakaov\w*|bambuck\w*)\b/
const milkSpecial=/\b(?:kondenzovan\w*|susen\w*|kokosov\w*|sojov\w*|mandlov\w*|ovesn\w*|ryzov\w*|rostlinn\w*|ochucen\w*|cokoladov\w*|kakaov\w*)\b/
const constraints=[/\b(?:bezlaktozov\w*|bez laktozy)\b/,/\b(?:bezlepkov\w*|bez lepku)\b/,/\b(?:bez cukru|zero|neslazen\w*)\b/,/\b(?:trvanliv\w*|uht)\b/,/\b(?:cerstv\w*)\b/,/\bpolotucn\w*\b/,/\bplnotucn\w*\b/,/\bnizkotucn\w*\b/,/\bodtucnen\w*\b/]
function compatible(key:string,offer:string):boolean {
  // Plain dairy milk/butter is not condensed milk or nut butter.
  for(const [family,special] of [['maslo',butterSpecial],['mleko',milkSpecial]] as const){
    if(allWords(family,key)&&allWords(family,offer)&&special.test(key)!==special.test(offer))return false
  }
  // An explicitly requested feature must be present in the advertised product.
  if(constraints.some(feature=>feature.test(key)&&!feature.test(offer)))return false
  return true
}
export function matchesDeal(name:string,deal:Deal):boolean {
  const key=matchText(name), product=matchText(deal.product), offer=matchText(deal.offer)
  if(!key||!compatible(key,offer+' '+product))return false
  if(key===product||key===offer||(aliases[product]||[]).includes(key))return true
  // A generic item name (e.g. mleko) is a whole word of the longer flyer title.
  if(allWords(key,offer)||allWords(key,product))return true
  // When the list's name has brand/package text, a complete product phrase in it
  // is a potential alternative. Do not match isolated fragments or a different type.
  if(words(offer).length>=2&&allWords(offer,key))return true
  return false
}
export function recommendations(name:string,offers:Deal[]):Deal[] {
  return offers.filter(d=>matchesDeal(name,d)).sort((a,b)=>a.unit===b.unit?a.unitPriceCzk-b.unitPriceCzk:a.unit.localeCompare(b.unit))
}
/** The list only reserves space when there is a real matching offer. */
export type RankedDeal={offer:Deal;priceCzk:number;unitPriceCzk:number;usesLoyalty:boolean}
export function rankedRecommendations(name:string,offers:Deal[],loyaltyStores:RetailerId[]=[]):{best?:RankedDeal;alternative?:RankedDeal} {
  const matched=recommendations(name,offers)
  const rank=(a:RankedDeal,b:RankedDeal)=>a.offer.unit===b.offer.unit?a.unitPriceCzk-b.unitPriceCzk||Number(!a.offer.loyaltyRequired)-Number(!b.offer.loyaltyRequired):a.offer.unit.localeCompare(b.offer.unit)
  const available:RankedDeal[]=[],conditional:RankedDeal[]=[]
  for(const d of matched){
    const id=storeId(d.retailer),eligible=d.loyaltyRequired&&!!id&&loyaltyStores.includes(id)
    if(!d.loyaltyRequired||eligible){available.push({offer:d,priceCzk:d.priceCzk,unitPriceCzk:d.unitPriceCzk,usesLoyalty:d.loyaltyRequired})}
    else{
      if(positive(d.withoutPriceCzk)&&positive(d.withoutUnitPriceCzk))available.push({offer:d,priceCzk:d.withoutPriceCzk,unitPriceCzk:d.withoutUnitPriceCzk,usesLoyalty:false})
      conditional.push({offer:d,priceCzk:d.priceCzk,unitPriceCzk:d.unitPriceCzk,usesLoyalty:true})
    }
  }
  const best=available.sort(rank)[0]
  const alternative=conditional.sort(rank).find(d=>!best||(d.offer.unit===best.offer.unit&&d.unitPriceCzk<best.unitPriceCzk))
  return {best,alternative}
}
export function inlineRecommendation(name:string,offers:Deal[],enabled:boolean):Deal|undefined {
  return enabled?rankedRecommendations(name,offers).best?.offer:undefined
}
export function searchDealsUrl(name:string) {const u=new URL('https://www.kupi.cz/hledej');u.searchParams.set('f',name);return u.toString()}
export function flyerUrl(id:RetailerId){return 'https://letakovalupa.cz/'+id}
export const money=(price:number)=>new Intl.NumberFormat('cs-CZ',{style:'currency',currency:'CZK'}).format(price)
export const dateLabel=(date:string)=>datePattern.test(date)?date.slice(8,10).replace(/^0/,'')+'. '+date.slice(5,7).replace(/^0/,'')+'. '+date.slice(0,4):date

/** RSS lists new editions, not necessarily today's editions. Interpret its printed validity without guessing. */
export function flyerDates(value:string):{from:string;to:string}|null {
  const clean=value.replace(/\s+/g,' ').trim()
  const match=clean.match(/^(\d{1,2})\.\s*(?:(\d{1,2})\.\s*)?(?:(\d{4})\s*)?[–-]\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/)
  if(!match)return null
  const [,fd,fm,fy,td,tm,ty]=match
  const year=Number(fy||(fm&&Number(fm)>Number(tm)?Number(ty)-1:ty))
  function date(y:number,m:number,d:number) {
    const iso=[y,String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('-')
    const time=Date.parse(iso+'T00:00:00Z')
    return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===iso?iso:null
  }
  const from=date(year,Number(fm||tm),Number(fd)),to=date(Number(ty),Number(tm),Number(td))
  return from&&to&&from<=to?{from,to}:null
}
export function flyerStatus(validity:string,today=pragueToday()):'active'|'upcoming'|'expired'|'unknown' {
  const dates=flyerDates(validity)
  return !dates?'unknown':dates.from>today?'upcoming':dates.to<today?'expired':'active'
}

/** Individually checked public flyer prices for the current period. Not a catalogue
 * copy and never extended past the verification date/printed validity. */
const individuallyVerified:Deal[]=[
  {retailer:'Albert',product:'Mléko',offer:'Albert Trvanlivé mléko 3,5%',packageSize:'1 l',priceCzk:16.9,unitPriceCzk:16.9,unit:'l',validFrom:'2026-12-27',validTo:'2027-01-03',sourceUrl:'https://letakovalupa.cz/albert/letak-pro-hypermarkety-27-12-2026/strana-27#offer-albert-trvanlive-mleko-3-5',loyaltyRequired:false,verifiedOn:'2026-12-29',condition:'Hypermarket; ověř prodejnu'},
  {retailer:'Albert',product:'Mléko',offer:'Madeta Jihočeské čerstvé mléko 1,5%',packageSize:'1 l',priceCzk:24.9,unitPriceCzk:24.9,unit:'l',validFrom:'2026-12-27',validTo:'2027-01-03',sourceUrl:'https://letakovalupa.cz/albert/letak-pro-hypermarkety-27-12-2026/strana-27',loyaltyRequired:false,verifiedOn:'2026-12-29',condition:'Hypermarket; ověř prodejnu'},
  {retailer:'Qanto',product:'Džus',offer:'Relax 100% jablko',packageSize:'1 l',priceCzk:28.19,unitPriceCzk:28.19,unit:'l',validFrom:'2026-12-16',validTo:'2026-12-31',sourceUrl:'https://letakovalupa.cz/qanto/letak-qanto-16-12-2026/strana-5',loyaltyRequired:false,verifiedOn:'2026-12-29',condition:'Leták Qanto+; ověř prodejnu'},
  {retailer:'Albert',product:'Džus',offer:'Pfanner Džus 100% jablko',packageSize:'2 l',priceCzk:69.9,unitPriceCzk:34.95,unit:'l',validFrom:'2026-12-27',validTo:'2027-01-03',sourceUrl:'https://letakovalupa.cz/albert/letak-pro-hypermarkety-27-12-2026/strana-30',loyaltyRequired:false,verifiedOn:'2026-12-29',condition:'Hypermarket; ověř prodejnu'}
]
// Verified individual loyalty offers, never inferred from crossed-out or 30-day prices.
const verifiedLoyalty:Deal[]=[
  {retailer:'Albert',product:'Máslo',offer:'Máslo',packageSize:'250 g',priceCzk:19.90,unitPriceCzk:79.60,unit:'kg',withoutPriceCzk:22.90,withoutUnitPriceCzk:91.60,validFrom:'2027-01-02',validTo:'2027-01-03',sourceUrl:'https://www.albert.cz/nase-prodejny/supermarket-letovice-ceskobratrska',loyaltyRequired:true,loyaltyLabel:'Můj Albert',sourceLabel:'ověřeno v aplikaci · odkaz na prodejnu',verifiedOn:'2027-01-02',condition:'Letovice, Českobratrská; ověř svou prodejnu'},
  {retailer:'Albert',product:'Pomazánkové tradiční',offer:'Madeta Jihočeské pomazánkové tradiční',packageSize:'150 g',priceCzk:24.90,unitPriceCzk:166,unit:'kg',withoutPriceCzk:28.90,withoutUnitPriceCzk:192.67,validFrom:'2026-12-27',validTo:'2027-01-03',sourceUrl:'https://letakovalupa.cz/albert/letak-pro-supermarkety-27-12-2026/strana-21',loyaltyRequired:true,loyaltyLabel:'Můj Albert',verifiedOn:'2027-01-02',condition:'Supermarket; vybrané druhy, ověř prodejnu'}
]
export function supplementalDeals(stores:RetailerId[],today=pragueToday()):Deal[]{
  return [...activeDeals({generatedOn:'2026-12-29',reportOk:true,flyersOk:false,offers:individuallyVerified,flyers:[]},stores,today),...activeDeals({generatedOn:'2027-01-02',reportOk:true,flyersOk:false,offers:verifiedLoyalty,flyers:[]},stores,today)]
}
