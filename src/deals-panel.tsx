import {useEffect,useMemo,useState} from 'react'
import {activeDeals,dateLabel,flyerStatus,flyerUrl,loadDealPrefs,matchesDeal,money,pragueToday,recommendations,retailers,safeSource,saveDealPrefs,searchDealsUrl,type Deal,type DealData,type DealPrefs,type RetailerId} from './deals'
import './deals.css'
type Item = {id:string;name:string;done:boolean}
type Props = {uid:string;items:Item[];online:boolean;addOffer:(name:string,qty:string)=>void}
function OfferCard({deal,add}:{deal:Deal;add?:()=>void}) {
  return <article className="deal-card">
    <strong>{deal.offer}</strong>
    <div>{deal.retailer} · {deal.packageSize}</div>
    <div className="deal-price"><b>{money(deal.priceCzk)}</b><span>{money(deal.unitPriceCzk)}/{deal.unit}</span></div>
    <small>Platnost {dateLabel(deal.validFrom)} – {dateLabel(deal.validTo)}{deal.loyaltyRequired?' · s věrnostní kartou':' · bez podmínky dle zdroje'}</small>
    <div className="deal-actions"><a href={deal.sourceUrl} target="_blank" rel="noopener noreferrer">Ověřit v letáku</a>{add&&<button type="button" className="secondary" onClick={add}>+ Přidat</button>}</div>
  </article>
}
export function DealsPanel({uid,items,online,addOffer}:Props) {
  const [prefs,setPrefs]=useState<DealPrefs>(()=>loadDealPrefs(uid))
  const [data,setData]=useState<DealData|null>(null)
  const [loading,setLoading]=useState(false)
  const [today,setToday]=useState(pragueToday)
  const [ready,setReady]=useState(false)
  useEffect(()=>{
    function refresh(){setToday(pragueToday())}
    window.addEventListener('focus',refresh)
    const timer=window.setInterval(refresh,60000)
    return()=>{window.removeEventListener('focus',refresh);window.clearInterval(timer)}
  },[])
  useEffect(()=>{
    if(!prefs.enabled)return
    const controller=new AbortController()
    setLoading(true)
    fetch(import.meta.env.BASE_URL+'deals-data.json',{signal:controller.signal,cache:'no-cache'}).then(response=>{
      if(!response.ok)throw Error('Feed unavailable')
      return response.json()
    }).then(next=>{if(!controller.signal.aborted){setData(next);setReady(true)}}).catch(()=>{if(!controller.signal.aborted){setData(null);setReady(true)}}).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    return()=>controller.abort()
  },[online,prefs.enabled,today])
  const offers=useMemo(()=>activeDeals(data,prefs.stores,today),[data,prefs.stores,today])
  const open=items.filter(item=>!item.done)
  const matches=open.map(item=>({item,deals:recommendations(item.name,offers)})).filter(row=>row.deals.length)
  const extra=offers.filter(deal=>!items.some(item=>matchesDeal(item.name,deal))).sort((a,b)=>a.product.localeCompare(b.product,'cs')||a.unitPriceCzk-b.unitPriceCzk)
  function change(next:DealPrefs){setPrefs(next);saveDealPrefs(uid,next)}
  function toggle(id:RetailerId){change({...prefs,stores:prefs.stores.includes(id)?prefs.stores.filter(x=>x!==id):[...prefs.stores,id]})}
  const feeds=Array.isArray(data?.flyers)?data.flyers.filter(f=>typeof f?.sourceUrl==='string'&&safeSource(f.sourceUrl)&&prefs.stores.includes(f.retailerId as RetailerId)&&typeof f.title==='string'&&typeof f.validity==='string'&&flyerStatus(f.validity,today)!=='expired'):[]
  return <details className="deals-panel">
    <summary>🏷️ Akce a letáky {prefs.enabled&&matches.length>0&&<><span className="deals-count">{matches.length} položek v akci</span>
      <span className="deals-peek">{matches.slice(0,2).map(({item,deals})=><span key={item.id}>{item.name}: {money(deals[0].priceCzk)} / {deals[0].packageSize} · {deals[0].retailer}</span>)}{matches.length>2&&<span>+ další {matches.length-2}</span>}</span></>}</summary>
    <div className="deals-content">
      <label className="deal-toggle"><input type="checkbox" checked={prefs.enabled} onChange={()=>change({...prefs,enabled:!prefs.enabled})}/>Doporučovat akční zboží</label>
      {prefs.enabled&&<>
        <details className="deal-store-settings"><summary>Moje obchody ({prefs.stores.length})</summary><div className="deal-stores">{retailers.map(r=><label key={r.id}><input type="checkbox" checked={prefs.stores.includes(r.id)} onChange={()=>toggle(r.id)}/>{r.name}</label>)}</div></details>
        {!prefs.stores.length?<p>Vyber alespoň jeden obchod.</p>:<>
          <p className="deals-help">Porovnáváme dostupné akční ceny z cenového přehledu deseti základních potravin. Nejde o všechny nabídky obchodů. Ověř v letáku region, typ prodejny a dostupnost; cenu z nabídky nemusí mít každá pobočka.</p>
          {loading&&!ready&&<p role="status">Načítám akční ceny…</p>}
          {ready&&!data?.reportOk&&<p role="status">Cenový přehled není dostupný. Letáky a ruční vyhledávání jsou níže.</p>}
          {ready&&data?.reportOk&&offers.length===0&&<p role="status">Pro vybrané obchody teď nemáme aktuální ověřenou cenu.</p>}
          {matches.length>0&&<section><h3>Akce k tvému seznamu</h3>{matches.map(({item,deals})=><div key={item.id} className="deal-group"><b>{item.name}</b><div>{deals.slice(0,5).map(d=><OfferCard key={[d.retailer,d.product,d.offer,d.packageSize,d.sourceUrl].join("|")} deal={d}/>)}</div></div>)}</section>}
          {open.length>0&&<details className="deal-search"><summary>Vyhledat další položky na Kupi.cz</summary><p className="deals-help">Odkaz předá jen vybraný název na Kupi.cz; ceny mimo ověřený přehled nezobrazujeme.</p><div>{open.map(item=><a key={item.id} href={searchDealsUrl(item.name)} target="_blank" rel="noopener noreferrer">{item.name}</a>)}</div></details>}
          {extra.length>0&&<details><summary>Další akční zboží ({extra.length})</summary><p className="deals-help">Přidat lze konkrétní produkt; množství v seznamu můžeš následně upravit.</p>{extra.map(d=><OfferCard key={[d.retailer,d.product,d.offer,d.packageSize,d.sourceUrl].join("|")} deal={d} add={online?()=>addOffer(d.offer,d.packageSize):undefined}/>)}</details>}
          <section><h3>Letáky vybraných obchodů</h3><div className="deal-flyers">{retailers.filter(r=>prefs.stores.includes(r.id)).map(r=><div key={r.id}><a href={flyerUrl(r.id)} target="_blank" rel="noopener noreferrer">{r.name} · aktuální letáky</a>{feeds.filter(f=>f.retailerId===r.id).slice(0,3).map(f=><a key={f.sourceUrl} className="deal-flyer-edition" href={f.sourceUrl} target="_blank" rel="noopener noreferrer">{flyerStatus(f.validity,today)==='upcoming'?'Připravuje se · ':flyerStatus(f.validity,today)==='active'?'Platí · ':'Ověřit termín · '}{f.title}</a>)}</div>)}</div></section>
          <small className="deals-help">Zdroj: <a href="https://letakovalupa.cz/cenovy-barometr" target="_blank" rel="noopener noreferrer">letakovalupa, Cenový barometr z letáků</a> (akční ceny z letáků{data?.weekFrom&&data?.weekTo?', týden '+dateLabel(data.weekFrom)+' – '+dateLabel(data.weekTo):data?.generatedOn?', aktualizace '+dateLabel(data.generatedOn):''}); <a href="https://letakovalupa.cz/rss" target="_blank" rel="noopener noreferrer">RSS letáků</a>. Zdroje nejsou spojeny s NaNákupem. Zobrazujeme jen aktuálně platné ceny. Seznam se při doporučování neposílá ven.</small>
        </>}
      </>}
    </div>
  </details>
}
