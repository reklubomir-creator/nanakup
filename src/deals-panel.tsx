import {useEffect,useMemo,useState} from 'react'
import {activeDeals,dateLabel,loadDealPrefs,money,pragueToday,recommendations,retailers,saveDealPrefs,searchDealsUrl,supplementalDeals,type Deal,type DealData,type DealPrefs,type RetailerId} from './deals'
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
export function DealRecommendation({name,offers,enabled}:{name:string;offers:Deal[];enabled:boolean}){
  if(!enabled)return null
  const best=recommendations(name,offers)[0]
  if(!best)return <a className="item-deal item-deal-search" href={searchDealsUrl(name)} target="_blank" rel="noopener noreferrer" aria-label={'Vyhledat akce: '+name}>🏷️ Najít akci na Kupi.cz</a>
  return <div className="item-deal-wrap">
    <a className="item-deal item-deal-price" href={best.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={name+': '+best.retailer+', '+money(best.priceCzk)+' / '+best.packageSize+', ověřit v letáku'}>
      <span>🏷️ <b>{best.retailer} · {money(best.priceCzk)}</b> / {best.packageSize}</span>
      <small>{best.offer} · {money(best.unitPriceCzk)}/{best.unit} · do {dateLabel(best.validTo)}{best.loyaltyRequired?' · s kartou':''}{best.condition?' · '+best.condition:''} · letakovalupa</small>
    </a>
    <a className="item-deal-more" href={searchDealsUrl(name)} target="_blank" rel="noopener noreferrer" aria-label={'Další akce: '+name}>Další ceny</a>
  </div>
}
export function DealSettings({prefs,update}:{prefs:DealPrefs;update:(value:DealPrefs)=>void}){
  function toggle(id:RetailerId){update({...prefs,stores:prefs.stores.includes(id)?prefs.stores.filter(x=>x!==id):[...prefs.stores,id]})}
  return <section className="deal-settings">
    <strong>Akční doporučení</strong>
    <label className="deal-toggle"><input type="checkbox" checked={prefs.enabled} onChange={()=>update({...prefs,enabled:!prefs.enabled})}/>Doporučovat akce u položek</label>
    {prefs.enabled&&<>
      <details className="deal-store-settings"><summary>Moje obchody ({prefs.stores.length})</summary><div className="deal-stores">{retailers.map(r=><label key={r.id}><input type="checkbox" checked={prefs.stores.includes(r.id)} onChange={()=>toggle(r.id)}/>{r.name}</label>)}</div></details>
      {!prefs.stores.length&&<p><small>Vyber alespoň jeden obchod pro ověřené cenové nabídky.</small></p>}
      <p className="deals-help">Ověřené ceny pocházejí z letáků a z <a href="https://letakovalupa.cz/cenovy-barometr" target="_blank" rel="noopener noreferrer">Cenového barometru z letáků</a>; nepokrývá všechny výrobky ani pobočky. Kupi.cz se otevře jen po stisknutí odkazu a dostane pouze název vyhledané položky.</p>
    </>}
  </section>
}
