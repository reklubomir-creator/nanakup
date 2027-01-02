import {useEffect,useMemo,useState} from 'react'
import {activeDeals,dateLabel,loadDealPrefs,money,pragueToday,rankedRecommendations,retailers,loyaltyPrograms,saveDealPrefs,supplementalDeals,type Deal,type DealData,type DealPrefs,type RetailerId} from './deals'
import './deals.css'

export function useDealPreferences(uid:string){
  const [prefs,setPrefs]=useState<DealPrefs>(()=>loadDealPrefs(uid))
  function update(next:DealPrefs){setPrefs(next);saveDealPrefs(uid,next)}
  return {prefs,update}
}
export function useDealOffers(prefs:DealPrefs,shopping:boolean,online:boolean){
  const [data,setData]=useState<DealData|null>(null)
  const [today,setToday]=useState(pragueToday)
  useEffect(()=>{
    function refresh(){setToday(pragueToday())}
    window.addEventListener('focus',refresh)
    const timer=window.setInterval(refresh,60000)
    return()=>{window.removeEventListener('focus',refresh);window.clearInterval(timer)}
  },[])
  useEffect(()=>{
    if(!shopping||!prefs.enabled||!prefs.stores.length||!online)return
    const controller=new AbortController()
    fetch(import.meta.env.BASE_URL+'deals-data.json',{signal:controller.signal,cache:'no-cache'}).then(response=>{
      if(!response.ok)throw Error('Feed unavailable')
      return response.json()
    }).then(next=>{if(!controller.signal.aborted)setData(next)}).catch(()=>{/* Keep already-loaded data only while its stated dates remain valid. */})
    return()=>controller.abort()
  },[online,shopping,prefs.enabled,prefs.stores.length,today])
  return useMemo(()=>[...activeDeals(data,prefs.stores,today),...supplementalDeals(prefs.stores,today)],[data,prefs.stores,today])
}

/** A link deliberately sits outside the checkbox button: touching a recommendation never checks off the item. */
export function DealRecommendation({name,offers,enabled,loyaltyStores}:{name:string;offers:Deal[];enabled:boolean;loyaltyStores:RetailerId[]}){
  if(!enabled)return null
  const {best,alternative}=rankedRecommendations(name,offers,loyaltyStores)
  if(!best&&!alternative)return null
  const render=(ranked:NonNullable<typeof best>,extra=false)=>{
    const d=ranked.offer
    const loyalty=d.loyaltyLabel?'aplikací '+d.loyaltyLabel:'věrnostní kartou / aplikací'
    const pricing=ranked.usesLoyalty?'s '+loyalty: d.loyaltyRequired?'bez aplikace / karty':''
    return <a key={d.sourceUrl+ranked.priceCzk} className="item-deal item-deal-price" href={d.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`${name}: ${d.retailer}, ${money(ranked.priceCzk)} / ${d.packageSize} ${pricing}, ověřit v letáku`}>
      <span>{extra?'📱':'🏷️'} <b>{d.retailer} · {money(ranked.priceCzk)}</b> / {d.packageSize}{pricing&&<strong className={ranked.usesLoyalty?'deal-loyalty':'deal-regular'}> · {pricing}</strong>}</span>
      <small>{d.offer} · {money(ranked.unitPriceCzk)}/{d.unit} · do {dateLabel(d.validTo)}{ranked.usesLoyalty&&d.withoutPriceCzk!==undefined?' · bez aplikace/karty '+money(d.withoutPriceCzk):''}{d.condition?' · '+d.condition:''} · {d.sourceLabel||'letakovalupa'}</small>
      {extra&&<small>Věrnostní cenu započítáš v Nastavení → Moje věrnostní aplikace.</small>}
    </a>
  }
  // Same advertised package: show the second price inline only once.
  const paired=best&&alternative&&best.offer===alternative.offer
  return <>{best&&render(best)}{paired&&alternative?<a className="item-deal item-deal-price" href={alternative.offer.sourceUrl} target="_blank" rel="noopener noreferrer"><span>📱 <b className="deal-loyalty">{money(alternative.priceCzk)} s aplikací {alternative.offer.loyaltyLabel||'nebo kartou'}</b> · {money(alternative.unitPriceCzk)}/{alternative.offer.unit}</span><small>Započítat: Nastavení → Moje věrnostní aplikace.</small></a>:alternative&&render(alternative,true)}</>
}
export function DealSettings({prefs,update}:{prefs:DealPrefs;update:(value:DealPrefs)=>void}){
  function toggle(id:RetailerId){update({...prefs,stores:prefs.stores.includes(id)?prefs.stores.filter(x=>x!==id):[...prefs.stores,id]})}
  function toggleLoyalty(id:RetailerId){update({...prefs,loyaltyStores:prefs.loyaltyStores.includes(id)?prefs.loyaltyStores.filter(x=>x!==id):[...prefs.loyaltyStores,id]})}
  return <section className="deal-settings">
    <strong>Akční doporučení</strong>
    <label className="deal-toggle"><input type="checkbox" checked={prefs.enabled} onChange={()=>update({...prefs,enabled:!prefs.enabled})}/>Doporučovat akce u položek</label>
    {prefs.enabled&&<>
      <details className="deal-store-settings"><summary>Moje obchody ({prefs.stores.length})</summary><div className="deal-stores">{retailers.map(r=><label key={r.id}><input type="checkbox" checked={prefs.stores.includes(r.id)} onChange={()=>toggle(r.id)}/>{r.name}</label>)}</div></details>
      <details className="deal-store-settings"><summary>Moje věrnostní aplikace ({prefs.loyaltyStores.length})</summary><p><small>Zaškrtni jen programy, které využíváš. Levnější cena s aplikací bude potom zařazena do porovnání.</small></p><div className="deal-stores">{retailers.filter(r=>loyaltyPrograms[r.id]&&prefs.stores.includes(r.id)).map(r=><label key={r.id}><input type="checkbox" checked={prefs.loyaltyStores.includes(r.id)} onChange={()=>toggleLoyalty(r.id)}/>{loyaltyPrograms[r.id]}</label>)}</div></details>
      {!prefs.stores.length&&<p><small>Vyber alespoň jeden obchod pro ověřené cenové nabídky.</small></p>}
      <p className="deals-help">Ověřené ceny pocházejí z letáků a z <a href="https://letakovalupa.cz/cenovy-barometr" target="_blank" rel="noopener noreferrer">Cenového barometru z letáků</a>; nepokrývá všechny výrobky ani pobočky. Barometr vynechává věrnostní ceny; zobrazujeme jen jednotlivě ověřené ceny z aplikací nebo letáků s přesnou podmínkou. Kupi.cz se otevře jen po stisknutí odkazu a dostane pouze název vyhledané položky.</p>
    </>}
  </section>
}
