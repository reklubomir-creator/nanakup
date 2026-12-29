import {useEffect,useRef,useState,type ChangeEvent,type ClipboardEvent} from 'react'
import {normalize} from './catalog'
import {readPdf} from './pdf-read'
import {materialKind,readPastedText} from './import-material'
import type {PdfItem,PdfImportResult} from './pdf-import'
type Row=PdfItem & {selected:boolean}
export function PdfImportForm({listName,existing,online,saving,save}:{listName:string;existing:string[];online:boolean;saving:boolean;save:(rows:PdfItem[])=>Promise<void>}){
  const [rows,setRows]=useState<Row[]>([])
  const [warnings,setWarnings]=useState<string[]>([])
  const [error,setError]=useState('')
  const [reading,setReading]=useState(false)
  const [progress,setProgress]=useState('')
  const [text,setText]=useState('')
  const [photoUrl,setPhotoUrl]=useState('')
  const [photoFile,setPhotoFile]=useState<Blob|null>(null)
  useEffect(()=>()=>{if(photoUrl)URL.revokeObjectURL(photoUrl)},[photoUrl])
  const generation=useRef(0)
  const pasteArea=useRef<HTMLTextAreaElement>(null)
  const duplicate=(name:string)=>existing.some(item=>normalize(item)===normalize(name))
  const selected=rows.filter(row=>row.selected&&row.name.trim())
  async function load(task:(report:(value:string)=>void)=>Promise<PdfImportResult>,message:string){
    const id=++generation.current
    setReading(true);setError('');setRows([]);setWarnings([]);setProgress(message)
    try{
      const result=await task(value=>{if(id===generation.current)setProgress(value)})
      if(id!==generation.current)return
      setRows(result.items.map(item=>({...item,selected:!result.manualReview&&!duplicate(item.name)})));setWarnings(result.warnings);if(result.rawText!==undefined)setText(result.rawText)
    }catch(error){
      if(id===generation.current)setError(error instanceof Error?error.message:'Soubor se nepodařilo načíst.')
    }finally{
      if(id===generation.current)setReading(false)
    }
  }
  async function readFile(file:File){
    const kind=materialKind(file)
    if(kind==='pdf'){setPhotoUrl('');setPhotoFile(null);return load(()=>readPdf(file),'Načítám položky z PDF…')}
    if(kind==='image'){setPhotoUrl(URL.createObjectURL(file));setPhotoFile(file);setText('');return load(async report=>(await import('./photo-read')).readPhoto(file,report),'Načítám fotku…')}
    setError('Vyber PDF nebo obrázek (JPG, PNG, apod.).')
  }
  function choose(event:ChangeEvent<HTMLInputElement>){
    const file=event.target.files?.[0]
    event.target.value=''
    if(file)void readFile(file)
  }
  function pasted(event:ClipboardEvent<HTMLTextAreaElement>){
    if(reading||saving)return
    const file=Array.from(event.clipboardData.files).find(file=>materialKind(file)!=='unknown')||
      Array.from(event.clipboardData.items).map(item=>item.kind==='file'?item.getAsFile():null).find(file=>file&&materialKind(file)!=='unknown')
    if(file){event.preventDefault();void readFile(file);return}
    const value=event.clipboardData.getData('text/plain')
    if(value){event.preventDefault();setText(value);void load(async()=>readPastedText(value),'Načítám vložený text…')}
  }
  async function clipboard(){
    setError('')
    try{
      if(navigator.clipboard?.read){
        try {
          const items=await navigator.clipboard.read()
          for(const item of items){
            const mime=item.types.find(type=>type==='application/pdf')||item.types.find(type=>type.startsWith('image/'))
            if(mime){const blob=await item.getType(mime);await readFile(new File([blob],mime==='application/pdf'?'schranka.pdf':'schranka.png',{type:mime}));return}
          }
          for(const item of items){
            if(item.types.includes('text/plain')){const value=await(await item.getType('text/plain')).text();setText(value);await load(async()=>readPastedText(value),'Načítám vložený text…');return}
          }
        }catch{/* iOS may only provide text or a native paste menu. */}
      }
      if(navigator.clipboard?.readText){
        const value=await navigator.clipboard.readText()
        if(value.trim()){setText(value);await load(async()=>readPastedText(value),'Načítám vložený text…');return}
      }
    }catch{/* The browser controls clipboard access. */}
    setError('Schránku se nepodařilo načíst přímo. Podrž prst v poli níže a vyber Vložit. Pokud Safari nepředá PDF jako soubor, vyber ho ze Souborů.')
    if(pasteArea.current){pasteArea.current.closest('details')?.setAttribute('open','');pasteArea.current.focus()}
  }
  function edit(index:number,patch:Partial<Row>){setRows(current=>current.map((row,i)=>i===index?{...row,...patch}:row))}
  return <div className="pdf-import">
    <p>Načti položky ze souboru, fotky nebo schránky. Uloží se pouze označené řádky do seznamu <strong>{listName}</strong>.</p>
    <p className="pdf-privacy">Při běžném importu PDF a fotky zůstávají v zařízení. AI je volitelná: snímek odešle na Cloudflare jen po stisknutí tlačítka. Ukládají se jen potvrzené položky.</p>
    <div className="import-sources">
      <label className="secondary import-source">📄 Vybrat PDF<input type="file" accept=".pdf,application/pdf" aria-label="Vybrat PDF" disabled={saving||reading} onChange={choose}/></label>
      <label className="secondary import-source">🖼️ Vybrat fotku<input type="file" accept="image/*" aria-label="Vybrat fotku" disabled={saving||reading} onChange={choose}/></label>
      <label className="secondary import-source">📷 Vyfotit<input type="file" accept="image/*" capture="environment" aria-label="Vyfotit" disabled={saving||reading} onChange={choose}/></label>
      <button type="button" className="secondary" disabled={saving||reading} onClick={()=>void clipboard()}>📋 Ze schránky</button>
    </div>
    {photoUrl&&<details className="import-photo" open><summary>📷 Fotka ke kontrole</summary><img src={photoUrl} alt="Vybraná fotka nákupního seznamu"/><button type="button" className="secondary ai-ocr" disabled={saving||reading||!online||!photoFile} onClick={()=>{if(photoFile)void load(async report=>(await import('./photo-ai')).readAiPhoto(photoFile,report),'Připravuji AI rozpoznávání…')}}>✨ Rozpoznat pomocí AI</button><small>Cloudflare Free · fotka se odešle pouze po stisknutí.</small></details>}
    <details className="import-text" open>
      <summary>Vložit text nebo soubor ručně</summary>
      <p className="pdf-privacy">U ručně psaných seznamů může pomoci Živý text ve Fotkách na iPhonu: zkopíruj rozpoznaný text a vlož jej sem. Množství napiš napravo od názvu (např. Rohlíky 10).</p>
      <textarea ref={pasteArea} aria-label="Vložený text nebo soubor" placeholder="Podrž prst a vlož zkopírovaný seznam, PDF nebo obrázek." value={text} onChange={event=>setText(event.target.value)} onPaste={pasted} disabled={saving||reading} rows={4}/>
      <button type="button" className="secondary" disabled={!text.trim()||saving||reading} onClick={()=>void load(async()=>readPastedText(text),'Načítám vložený text…')}>Rozpoznat text</button>
    </details>
    {reading&&<p role="status">{progress}</p>}
    {error&&<p className="pdf-warning" role="alert">{error}</p>}
    {warnings.map((warning,index)=><p className="pdf-warning" key={index}>{warning}</p>)}
    {rows.length>0&&<>
      <div className="pdf-preview-heading"><strong>{rows.length} rozpoznaných položek · {selected.length} vybráno</strong>
        <div className="inline"><button type="button" className="quiet" disabled={saving} onClick={()=>setRows(current=>current.map(row=>({...row,selected:true})))}>Vybrat vše</button><button type="button" className="quiet" disabled={saving} onClick={()=>setRows(current=>current.map(row=>({...row,selected:false})))}>Zrušit výběr</button></div>
      </div>
      <ul className="pdf-preview" aria-label="Náhled položek importu">{rows.map((row,index)=><li className="pdf-row" key={index}>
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
  </div>
}
