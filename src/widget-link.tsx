import {useEffect,useState,type FormEvent} from 'react'
import {collection,doc,onSnapshot,query,where,setDoc,deleteDoc,serverTimestamp} from 'firebase/firestore'
import {db,type List} from './db'

type Pairing={id:string;label:string;listId:string;canCheck:boolean}
const collectionRef=()=>collection(db,'widgetLinks')
export function WidgetLink({list,uid,online}:{list:List;uid:string;online:boolean}) {
  const [canCheck,setCanCheck]=useState(false)
  const [code,setCode]=useState(''),[links,setLinks]=useState<Pairing[]>([]),[busy,setBusy]=useState(false),[status,setStatus]=useState('')
  useEffect(()=>onSnapshot(query(collectionRef(),where('grantor','==',uid)),snapshot=>{
    setLinks(snapshot.docs.map(d=>({id:d.id,...d.data()} as Pairing)).filter(d=>d.listId===list.id))
  },()=>setStatus('Propojení widgetu zatím není dostupné.')), [uid,list.id])
  async function pair(e:FormEvent){
    e.preventDefault();const id=code.trim();if(!/^[A-Za-z0-9]{28}$/.test(id)||busy||!online)return
    setBusy(true);setStatus('')
    try{await setDoc(doc(collectionRef(),id),{listId:list.id,label:list.name,grantor:uid,createdAt:serverTimestamp(),canCheck});setCode('');setStatus('Widget připojen. Otevři Scriptable a spusť NaNákup znovu.')}
    catch{setStatus('Připojení se nepodařilo. Zkontroluj kód, případně odpoj předchozí seznam.')}
    finally{setBusy(false)}
  }
  async function revoke(id:string){setBusy(true);try{await deleteDoc(doc(collectionRef(),id));setStatus('Přístup widgetu odebrán.')}catch{setStatus('Přístup se nepodařilo odebrat.')}finally{setBusy(false)}}
  return <section className="widget-link"><h3>Widget na iPhone</h3>
    <p><small>Widget zobrazuje jen zbývající položky tohoto seznamu. Volitelně je může označit za hotové, ale nemůže přidávat, mazat ani měnit názvy nebo množství. Po odpojení už nemá přístup.</small></p>
    <a className="secondary widget-download" href="./nanakup-widget.js?v=1.6" download="NaNakup.js">↓ Stáhnout skript pro Scriptable</a>
    <form onSubmit={pair}><label>Kód zařízení ze Scriptable<input value={code} onChange={e=>setCode(e.target.value.trim())} maxLength={28} autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} placeholder="Vlož kód zařízení"/></label>
    <label className="switch"><input type="checkbox" checked={canCheck} onChange={e=>setCanCheck(e.target.checked)}/> Povolit odškrtávání z plochy</label><button className="primary" disabled={!online||busy||!/^[A-Za-z0-9]{28}$/.test(code)}>Připojit widget</button></form>
    {links.length>0&&<ul className="members">{links.map(link=><li key={link.id}><span>Widget • {link.id.slice(-5)} · {link.canCheck?'odškrtávání':'jen čtení'}</span><button className="quiet" disabled={!online||busy} onClick={()=>void revoke(link.id)}>Odpojit</button></li>)}</ul>}
    {status&&<p role="status"><small>{status}</small></p>}
  </section>
}
