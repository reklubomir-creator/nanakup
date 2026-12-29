import {useRef,useState,type ChangeEvent} from 'react'
import {normalize} from './catalog'
import {readPdf} from './pdf-read'
import type {PdfItem} from './pdf-import'
type Row=PdfItem & {selected:boolean}
export function PdfImportForm({listName,existing,online,saving,save}:{listName:string;existing:string[];online:boolean;saving:boolean;save:(rows:PdfItem[])=>Promise<void>}){
  const [rows,setRows]=useState<Row[]>([])
  const [warnings,setWarnings]=useState<string[]>([])
  const [fileName,setFileName]=useState('')
  const [error,setError]=useState('')
  const [reading,setReading]=useState(false)
  const generation=useRef(0)
  const fileInput=useRef<HTMLInputElement>(null)
  const duplicate=(name:string)=>existing.some(item=>normalize(item)===normalize(name))
  const selected=rows.filter(row=>row.selected&&row.name.trim())
  async function choose(event:ChangeEvent<HTMLInputElement>){
    const file=event.target.files?.[0]
    if(!file)return
    const id=++generation.current
    setReading(true);setError('');setRows([]);setWarnings([]);setFileName(file.name)
    try{
      const result=await readPdf(file)
      if(id!==generation.current)return
      setRows(result.items.map(item=>({...item,selected:!duplicate(item.name)})));setWarnings(result.warnings)
    }catch(error){
      if(id===generation.current)setError(error instanceof Error?error.message:'PDF se nepodařilo načíst.')
    }finally{
      if(id===generation.current)setReading(false)
    }
  }
  function edit(index:number,patch:Partial<Row>){setRows(current=>current.map((row,i)=>i===index?{...row,...patch}:row))}
  return <div className="pdf-import">
    <p>Vyber dodací list nebo seznam v PDF. Položky načteme do náhledu; uloží se jen označené řádky do seznamu <strong>{listName}</strong>.</p>
    <p className="pdf-privacy">PDF zůstává v zařízení. Do seznamu se ukládají jen potvrzené názvy a množství.</p>
    <label className="pdf-file">PDF soubor<input ref={fileInput} type="file" accept=".pdf,application/pdf" aria-label="Vybrat PDF" disabled={saving||reading} onChange={event=>void choose(event)}/></label>
    {reading&&<p role="status">Načítám položky z PDF…</p>}
    {error&&<p className="pdf-warning" role="alert">{error}</p>}
    {warnings.map((warning,index)=><p className="pdf-warning" key={index}>{warning}</p>)}
    {rows.length>0&&<>
      <div className="pdf-preview-heading"><strong>{rows.length} rozpoznaných položek · {selected.length} vybráno</strong>
        <div className="inline"><button type="button" className="quiet" disabled={saving} onClick={()=>setRows(current=>current.map(row=>({...row,selected:true})))}>Vybrat vše</button><button type="button" className="quiet" disabled={saving} onClick={()=>setRows(current=>current.map(row=>({...row,selected:false})))}>Zrušit výběr</button></div>
      </div>
      <ul className="pdf-preview" aria-label="Náhled položek PDF">{rows.map((row,index)=><li className="pdf-row" key={index}>
        <input type="checkbox" aria-label={'Přidat '+row.name} checked={row.selected} disabled={saving} onChange={event=>edit(index,{selected:event.target.checked})}/>
        <div><input aria-label={'Položka '+(index+1)} value={row.name} maxLength={120} disabled={saving} onChange={event=>edit(index,{name:event.target.value})}/>
          <input aria-label={'Množství '+(index+1)} value={row.qty} maxLength={80} placeholder="Množství / poznámka" disabled={saving} onChange={event=>edit(index,{qty:event.target.value})}/>
          {duplicate(row.name)&&<span className="pdf-duplicate">Už je v nehotových položkách. Zaškrtnutím přidáš další samostatnou položku.</span>}
        </div>
      </li>)}</ul>
      <div className="pdf-submit"><button type="button" className="primary" disabled={!selected.length||saving||!online} onClick={()=>void save(selected.map(row=>({name:row.name.trim(),qty:row.qty.trim()})))}>{saving?'Ukládám…':'Přidat vybrané ('+selected.length+')'}</button>
        {!online&&<small>Pro potvrzení importu se připoj k internetu.</small>}
      </div>
    </>}
    {fileName&&!reading&&!rows.length&&<button type="button" className="secondary" disabled={saving} onClick={()=>{if(fileInput.current){fileInput.current.value='';fileInput.current.click()}}}>Zkusit jiné PDF</button>}
  </div>
}
